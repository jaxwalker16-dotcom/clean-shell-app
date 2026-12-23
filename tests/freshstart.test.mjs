// Fresh start: jobs from before Dec 23, 2026 that were never finished in the CRM don't ask to be closed out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const DAY = 864e5, before = Date.UTC(2026, 11, 1), after = Date.UTC(2026, 11, 24);
const billStatus = j => (j.billing && j.billing.status) || 'none';
const flow = 'const DB = { put: async () => {} };' + grab('const STAGES', 'function stagePill');
const { stageIdx, isOldJob, workStage } = new Function('billStatus', flow + '; return { stageIdx, isOldJob, workStage };')(billStatus);

test('old unfinished jobs count as closed; today, upcoming and new ones do not', () => {
  const job = { createdAt: before, date: '2026-12-22', status: 'Scheduled' };
  assert.equal(stageIdx(job), 6);
  assert.equal(workStage(job), 0);
  assert.equal(isOldJob({ ...job, date: '2026-12-23' }), false);
  assert.equal(isOldJob({ ...job, date: '2027-01-05' }), false);
  assert.equal(isOldJob({ ...job, createdAt: after }), false); // a past job added later works as usual
  assert.equal(isOldJob({ ...job, reopenedAt: after }), false);
  assert.equal(isOldJob({ ...job, stage: 'complete' }), false); // really finished here
  assert.equal(isOldJob({ createdAt: before, status: 'Scheduled' }), false); // no date, still to be booked
  assert.equal(isOldJob({ createdAt: before, status: 'Done' }), true);
});

test('old jobs send no quote, payment or review texts', () => {
  const rules = [['quotefu', 'quote'], ['payfu', 'unpaid'], ['review', 'done']].map(([id, trigger]) => ({ id, trigger, amount: 1, unit: 'days', hour: null, text: 'x' }));
  const run = new Function('billStatus', 'FU_TRIGGERS', 'FU_UNITS', 'DAY', 'FollowUps', 'digits', 'jobDate', 'jobStart', 'sentKind', 'fillMsg', flow + grab('function computeFollowups', 'function followUpSheet') + '; return computeFollowups;')(
    billStatus, { quote: 1, unpaid: 1, done: 1 }, { days: DAY }, DAY, { get: () => rules }, s => String(s || '').replace(/\D/g, ''), j => new Date(j.date + 'T12:00:00').getTime(), () => new Date(), () => false, t => t);
  const base = { phone: '5555550100', createdAt: before, status: 'Done' }, now = Date.now();
  const kinds = date => run([{ ...base, id: 'a', date, quoteSentAt: now, billing: { status: 'quote' } }, { ...base, id: 'b', date, billing: { status: 'invoiced', sentAt: now } }, { ...base, id: 'c', date, stage: 'close', billing: { status: 'paid', paidAt: now } }]).map(i => i.k).sort();
  assert.deepEqual(kinds('2026-12-10'), []);
  assert.deepEqual(kinds('2026-12-23'), ['payfu', 'quotefu', 'review']);
});
