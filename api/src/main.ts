import 'reflect-metadata';
import { Body, Controller, Get, HttpException, Module, Param, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';
import { PoolClient } from 'pg';
import { pool } from './database';
import { validBooking } from './scheduling';
let sockets: WebSocketServer | undefined;
function notify() {
  for (const client of sockets?.clients || []) if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'display_updated' }));
}
function text(value: unknown, max = 160): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new HttpException('A valid name is required', 422);
  return value.trim();
}
function id(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new HttpException('Invalid ID', 400);
  return value;
}
async function transaction<T>(fn: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try { await c.query('BEGIN'); const result = await fn(c); await c.query('COMMIT'); return result; }
  catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}
async function event(c: PoolClient, ticket: string, action: string) {
  await c.query('INSERT INTO ticket_events(id,ticket_id,action) VALUES($1,$2,$3)', [randomUUID(),ticket,action]);
}
@Controller()
class QueueController {
  @Get('catalog') async catalog() {
    const [organizations, branches, services] = await Promise.all([
      pool.query('SELECT * FROM organizations ORDER BY name'),
      pool.query('SELECT * FROM branches ORDER BY name'),
      pool.query('SELECT * FROM services ORDER BY name')
    ]);
    return { organizations: organizations.rows, branches: branches.rows, services: services.rows };
  }
  @Post('organizations') async organization(@Body() b: any) {
    return (await pool.query('INSERT INTO organizations(id,name) VALUES($1,$2) RETURNING *', [randomUUID(),text(b?.name)])).rows[0];
  }
  @Post('branches') async branch(@Body() b: any) {
    return (await pool.query('INSERT INTO branches(id,organization_id,name) SELECT $1,id,$3 FROM organizations WHERE id=$2 RETURNING *', [randomUUID(),id(b?.organizationId),text(b?.name)])).rows[0] || this.missing();
  }
  @Post('services') async service(@Body() b: any) {
    if (!Number.isInteger(b?.durationMinutes) || b.durationMinutes < 1 || b.durationMinutes > 480 || !Number.isInteger(b?.capacity) || b.capacity < 1 || b.capacity > 100) throw new HttpException('Invalid duration or capacity', 422);
    return (await pool.query('INSERT INTO services(id,branch_id,name,duration_minutes,capacity,description) SELECT $1,id,$3,$4,$5,$6 FROM branches WHERE id=$2 RETURNING *', [randomUUID(),id(b.branchId),text(b.name),b.durationMinutes,b.capacity,String(b.description || '').slice(0,2000)])).rows[0] || this.missing();
  }
  @Post('appointments') async appointment(@Body() b: any) {
    if (!validBooking(b)) throw new HttpException('Invalid booking', 422);
    return transaction(async c => {
      const service = (await c.query('SELECT * FROM services WHERE id=$1 AND active=true FOR UPDATE', [id(b.serviceId)])).rows[0];
      if (!service) this.missing();
      const start = new Date(b.startsAt), end = new Date(start.getTime() + service.duration_minutes * 60000);
      const count = (await c.query("SELECT COUNT(*)::int AS n FROM appointments WHERE service_id=$1 AND status IN ('booked','checked_in') AND starts_at < $3 AND ends_at > $2", [service.id,start,end])).rows[0].n;
      if (count >= service.capacity) throw new HttpException('This time slot is full', 409);
      return (await c.query('INSERT INTO appointments(id,service_id,customer,starts_at,ends_at) VALUES($1,$2,$3,$4,$5) RETURNING *', [randomUUID(),service.id,text(b.customer),start,end])).rows[0];
    });
  }
  @Get('appointments') async appointments() {
    return (await pool.query('SELECT a.*,s.name AS service_name FROM appointments a JOIN services s ON s.id=a.service_id ORDER BY starts_at DESC LIMIT 200')).rows;
  }
  @Post('appointments/:id/:action') async appointmentAction(@Param('id') key: string, @Param('action') action: string) {
    if (!['cancelled','no_show'].includes(action)) throw new HttpException('Unknown action', 400);
    const row = (await pool.query("UPDATE appointments SET status=$1 WHERE id=$2 AND status='booked' RETURNING *", [action,id(key)])).rows[0];
    return row || this.missing();
  }
  @Post('tickets') async ticket(@Body() b: any) {
    const result = await transaction(async c => {
      let serviceId = b?.serviceId, appointmentId: string|null = null;
      if (b?.appointmentId) {
        appointmentId = id(b.appointmentId);
        const a = (await c.query("UPDATE appointments SET status='checked_in' WHERE id=$1 AND status='booked' RETURNING service_id", [appointmentId])).rows[0];
        if (!a) this.missing();
        serviceId = a.service_id;
      }
      const priority = b?.priority === true ? 1 : 0;
      const row = (await c.query('INSERT INTO tickets(id,service_id,appointment_id,priority) SELECT $1,id,$3,$4 FROM services WHERE id=$2 AND active=true RETURNING *', [randomUUID(),id(serviceId),appointmentId,priority])).rows[0];
      if (!row) this.missing();
      await event(c,row.id,'created'); return row;
    });
    notify(); return result;
  }
  @Get('tickets') async tickets() {
    return (await pool.query('SELECT t.*,s.name AS service_name FROM tickets t JOIN services s ON s.id=t.service_id ORDER BY t.number DESC LIMIT 200')).rows;
  }
  @Post('tickets/call-next') async next(@Body() b: any) {
    const result = await transaction(async c => {
      const row = (await c.query("SELECT * FROM tickets WHERE service_id=$1 AND status='waiting' ORDER BY priority DESC,number LIMIT 1 FOR UPDATE SKIP LOCKED", [id(b.serviceId)])).rows[0];
      if (!row) throw new HttpException('No waiting tickets', 404);
      const updated = (await c.query("UPDATE tickets SET status='called',desk=$1,called_at=now() WHERE id=$2 RETURNING *", [text(b.desk,80),row.id])).rows[0];
      await event(c,row.id,'called'); return updated;
    });
    notify(); return result;
  }
  @Post('tickets/:id/:action') async ticketAction(@Param('id') key: string, @Param('action') action: string, @Body() b: any) {
    const allowed: Record<string, [string[],string]> = { recall: [['called'],'called'], serve: [['called'],'served'], absent: [['called'],'absent'], skip: [['called'],'waiting'], cancel: [['waiting','called'],'cancelled'], pause: [['called'],'paused'], resume: [['paused'],'called'], transfer: [['waiting','called'],'waiting'] };
    const rule = allowed[action];
    if (!rule) throw new HttpException('Unknown action', 400);
    const result = await transaction(async c => {
      const row = (await c.query('SELECT * FROM tickets WHERE id=$1 FOR UPDATE', [id(key)])).rows[0];
      if (!row) this.missing();
      if (!rule[0].includes(row.status)) throw new HttpException('Invalid ticket transition', 409);
      const service = action === 'transfer' ? id(b.serviceId) : row.service_id;
      const updated = (await c.query("UPDATE tickets SET status=$1::varchar,service_id=$2,finished_at=CASE WHEN $1::varchar IN ('served','absent','cancelled') THEN now() ELSE NULL END WHERE id=$3 RETURNING *", [rule[1],service,key])).rows[0];
      await event(c,key,action); return updated;
    });
    notify(); return result;
  }
  @Get('display') async display() {
    return (await pool.query("SELECT t.number,t.desk,t.status,s.name AS service_name FROM tickets t JOIN services s ON s.id=t.service_id WHERE t.status IN ('called','waiting') ORDER BY t.called_at DESC NULLS LAST,t.number LIMIT 100")).rows;
  }
  @Get('analytics') async analytics() {
    return (await pool.query("SELECT s.name AS service_name,COUNT(t.id)::int AS tickets,COUNT(t.id) FILTER (WHERE t.status='served')::int AS served,COUNT(t.id) FILTER (WHERE t.status='absent')::int AS absent,COALESCE(AVG(EXTRACT(EPOCH FROM (t.called_at-t.created_at))/60),0) AS average_wait_minutes,COALESCE(AVG(EXTRACT(EPOCH FROM (t.finished_at-t.called_at))/60) FILTER (WHERE t.status='served'),0) AS average_service_minutes FROM services s LEFT JOIN tickets t ON t.service_id=s.id GROUP BY s.id,s.name ORDER BY s.name")).rows;
  }
  @Get('tickets/:id/events') async events(@Param('id') key: string) {
    return (await pool.query('SELECT action,created_at FROM ticket_events WHERE ticket_id=$1 ORDER BY created_at', [id(key)])).rows;
  }
  private missing(): never { throw new HttpException('Record not found', 404); }
}
@Module({ controllers: [QueueController] })
class AppModule {}
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.WEB_ORIGIN || 'http://localhost:5173' });
  await app.init();
  sockets = new WebSocketServer({ server: app.getHttpServer(), path: '/display-socket' });
  await app.listen(Number(process.env.PORT || 3002), '127.0.0.1');
}
bootstrap().catch(e => { console.error(e.message); process.exitCode = 1; });
