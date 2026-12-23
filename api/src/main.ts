import 'reflect-metadata';
import { Body, Controller, Get, HttpException, Module, Param, Patch, Post } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { pool } from './database';
import { canTransition, states, validItem, type WorkState } from './validation';

@Controller('items')
class ItemsController {
  @Get()
  async list() {
    return (await pool.query('SELECT * FROM work_items ORDER BY created_at DESC LIMIT 500')).rows;
  }
  @Get(':id/events')
  async events(@Param('id') id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpException('Invalid item ID', 400);
    return (await pool.query('SELECT state, created_at FROM work_events WHERE item_id=$1 ORDER BY created_at', [id])).rows;
  }
  @Post()
  async create(@Body() body: any) {
    if (!validItem(body)) throw new HttpException('A title and valid priority are required', 422);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const id = randomUUID();
      const result = await client.query("INSERT INTO work_items(id,title,description,priority,state) VALUES($1,$2,$3,$4,'queued') RETURNING *", [id, body.title.trim(), body.description || '', body.priority]);
      await client.query("INSERT INTO work_events(id,item_id,state) VALUES($1,$2,'queued')", [randomUUID(), id]);
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
  @Patch(':id/state')
  async transition(@Param('id') id: string, @Body('state') state: WorkState) {
    if (!/^[0-9a-f-]{36}$/i.test(id) || !states.includes(state)) throw new HttpException('Invalid item or state', 400);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const current = (await client.query('SELECT * FROM work_items WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!current) throw new HttpException('Item not found', 404);
      if (!canTransition(current.state, state)) throw new HttpException('Transition is not allowed', 409);
      const result = await client.query('UPDATE work_items SET state=$1,updated_at=now() WHERE id=$2 RETURNING *', [state, id]);
      await client.query('INSERT INTO work_events(id,item_id,state) VALUES($1,$2,$3)', [randomUUID(), id, state]);
      await client.query('COMMIT');
      return result.rows[0];
    } catch (error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
  }
}
@Module({ controllers: [ItemsController] })
class AppModule {}
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: process.env.WEB_ORIGIN || 'http://localhost:5173' });
  await app.listen(Number(process.env.PORT || 3002), '127.0.0.1');
}
bootstrap().catch(error => { console.error(error.message); process.exitCode = 1; });
