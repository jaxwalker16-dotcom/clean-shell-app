// Job flow: every job sits on one of six steps, and older jobs get theirs from status and payment.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const STAGES = ['), end = html.indexOf('const jobOpenStep');
const billStatus = j => (j.billing && j.billing.status) || (j.items && j.items.length ? 'quote' : 'none');
const { stageIdx, setStage } = new Function('billStatus', 'DB', html.slice(start, end) + '; return { stageIdx, setStage };')(billStatus, { put: async () => {} });

test('older jobs get a step from their status and payment', () => {
  assert.equal(stageIdx({ status: 'Scheduled' }), 0);
  assert.equal(stageIdx({ status: 'On the way' }), 1);
  assert.equal(stageIdx({ status: 'Arrived' }), 2);
  assert.equal(stageIdx({ status: 'In progress' }), 3);
  assert.equal(stageIdx({ status: 'Done' }), 4); // finished but unpaid: still needs paying
  assert.equal(stageIdx({ status: 'Done', billing: { status: 'paid' } }), 6); // old paid jobs count as complete
});

test('a step never moves backward when a text updates the status', () => {
  assert.equal(stageIdx({ stage: 'work', status: 'On the way' }), 3);
  assert.equal(stageIdx({ stage: 'booked', status: 'On the way' }), 1);
  assert.equal(stageIdx({ stage: 'close', status: 'Done', billing: { status: 'paid' } }), 5);
  assert.equal(stageIdx({ stage: 'complete', status: 'Done' }), 6);
});

test('moving a step keeps the old status in step for the schedule', async () => {
  const j = { status: 'Scheduled' };
  await setStage(j, 2); assert.deepEqual([j.stage, j.status], ['checkin', 'Arrived']);
  await setStage(j, 4); assert.deepEqual([j.stage, j.status], ['finish', 'Done']);
  await setStage(j, 6); assert.equal(j.stage, 'complete'); assert.ok(j.closedAt);
});
