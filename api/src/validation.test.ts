import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canTransition, validItem } from './validation';
test('work items follow the permitted lifecycle', () => {
  assert.equal(canTransition('queued', 'running'), true);
  assert.equal(canTransition('running', 'completed'), true);
  assert.equal(canTransition('completed', 'queued'), false);
  assert.equal(canTransition('failed', 'queued'), true);
});
test('work item input requires a title and priority', () => {
  assert.equal(validItem({ title: 'Prepare report', priority: 'high' }), true);
  assert.equal(validItem({ title: ' ', priority: 'high' }), false);
  assert.equal(validItem({ title: 'Report', priority: 'unknown' }), false);
});
