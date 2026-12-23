import assert from 'node:assert/strict';
import WebSocket from 'ws';
const base = process.env.API_URL || 'http://127.0.0.1:3002';
async function call(path, body, expected = 200) {
  const r = await fetch(base + '/' + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json();
  assert.equal(r.status, expected, path + ' ' + JSON.stringify(data));
  return data;
}
const org = await call('organizations', { name: 'Service Center' }, 201);
const branch = await call('branches', { organizationId: org.id, name: 'Central' }, 201);
const service = await call('services', { branchId: branch.id, name: 'Documents', durationMinutes: 30, capacity: 1 }, 201);
const second = await call('services', { branchId: branch.id, name: 'Collections', durationMinutes: 15, capacity: 1 }, 201);
const booking = { serviceId: service.id, customer: 'Visitor', startsAt: '2028-01-10T10:00:00Z' };
const appointment = await call('appointments', booking, 201);
await call('appointments', booking, 409);
const socket = new WebSocket(base.replace(/^http/, 'ws') + '/display-socket');
await new Promise((resolve, reject) => { socket.once('open', resolve); socket.once('error', reject); });
const update = new Promise((resolve, reject) => { socket.once('message', resolve); socket.once('error', reject); });
const ticket = await call('tickets', { appointmentId: appointment.id }, 201);
await update; socket.close();
await call('tickets/call-next', { serviceId: service.id, desk: 'Desk 1' }, 201);
await call('tickets/' + ticket.id + '/transfer', { serviceId: second.id }, 201);
await call('tickets/call-next', { serviceId: second.id, desk: 'Desk 2' }, 201);
await call('tickets/' + ticket.id + '/serve', {}, 201);
const history = await call('tickets/' + ticket.id + '/events');
assert.deepEqual(history.map(e => e.action), ['created','called','transfer','called','serve']);
assert.equal((await call('analytics')).find(x => x.service_name === 'Collections').served, 1);
console.log('QueueFlow PostgreSQL and WebSocket workflow passed.');
