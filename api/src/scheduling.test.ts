import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validBooking, overlaps, waitMinutes } from './scheduling';
test('bookings require a service, customer and date', () => {
  assert.equal(validBooking({ serviceId: '11111111-1111-1111-1111-111111111111', customer: 'Visitor', startsAt: '2026-12-24T10:00:00Z' }), true);
  assert.equal(validBooking({ customer: '', startsAt: 'bad' }), false);
});
test('adjacent appointments do not overlap and waits use elapsed time', () => {
  assert.equal(overlaps(0, 10, 10, 20), false);
  assert.equal(overlaps(0, 10, 9, 20), true);
  assert.equal(waitMinutes(new Date(0), new Date(180000)), 3);
});
