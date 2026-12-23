// Referral credit: who earns what, when, and how much of it a job can use.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bookingHandler } from '../netlify/functions/_portal.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), html = read('index.html');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const DAY = 864e5, T0 = new Date(2026, 11, 28).getTime();
const load = (taxRate = 0) => new Function('DAY', 'Settings', 'digits', 'money', 'uid', 'DB',
  grab('function jobDate', 'function fmtDate') + grab('function jobTotal', 'function billPill') + grab('const REWARDS =', '// ---- quote options')
  + '; return { jobTotal, rewardLedger, referralReward, creditRoom, canGetFriendOff, matchReferrer, rewardTasks, rewardReport, rewardText };')(DAY, { get: () => ({ taxRate }) }, s => String(s || '').replace(/\D/g, ''), n => '$' + n, () => 'id', {});
const R = load();
let n = 0;
const job = (customerId, price, day = 0, x = {}) => ({ id: 'j' + ++n, customerId, items: [{ name: 'Detail', price, qty: 1 }], billing: { status: 'paid', paidAt: T0 + day * DAY }, ...x });
const ann = { id: 'a', name: 'Ann Lee' }, bob = { id: 'b', name: 'Bob Ray', referredBy: 'a' }, cs = [ann, bob];
const bal = (jobs, now = T0 + 30 * DAY, c = ann, all = cs) => R.rewardLedger(c, all, jobs, now).balance;

test('a friend earns $50 from $200, $100 from $600, and nothing below, before payment, or as an old client', () => {
  assert.equal(bal([job('b', 199)]), 0);
  assert.equal(bal([job('b', 200)]), 50);
  assert.equal(bal([job('b', 599)]), 50);
  assert.equal(bal([job('b', 600)]), 100);
  assert.equal(bal([job('b', 300, 0, { billing: { status: 'invoiced' } })]), 0);
  assert.equal(bal([job('b', 300, -60), job('b', 300, 1)]), 0);
  assert.equal(bal([job('b', 300), job('b', 900, 5)]), 50, 'only the first job counts');
});

test('the $25 friend discount does not drop a $216 job below the line', () => {
  const j = job('b', 216, 0, { friendOff: true });
  assert.equal(R.jobTotal(j).total, 191);
  assert.equal(bal([j]), 50);
  assert.equal(R.jobTotal(job('b', 150, 0, { friendOff: true })).total, 150);
});

test('a friend who joins a membership earns $50 after the second paid visit', () => {
  const m = { ...bob, membership: { active: true, since: T0 - DAY } }, all = [ann, m];
  assert.equal(bal([job('b', 209)], undefined, ann, all), 0);
  assert.equal(bal([job('b', 119), job('b', 119, 28)], undefined, ann, all), 50);
  assert.equal(bal([job('b', 899), job('b', 119, 28)], undefined, ann, all), 100);
});

test('own details earn 5 per $100 of what was paid, but not member visits or old jobs', () => {
  assert.equal(bal([job('a', 259)]), 12);
  assert.equal(bal([job('a', 259, -60)]), 0);
  assert.equal(bal([job('a', 119, 0, { member: true, items: [{ name: 'Monthly (Small) visit', price: 119 }] })]), 0);
  assert.equal(load(7).rewardLedger(ann, cs, [job('a', 200)], T0 + DAY).balance, 10, 'tax earns nothing');
});

test('credit covers at most half of a visit and is taken off the balance', () => {
  const next = job('a', 119, 5, { billing: { status: 'quote' } }), jobs = [job('b', 700), next];
  assert.equal(R.creditRoom(next, bal(jobs)), 59);
  next.credit = 59; next.creditAt = T0 + 5 * DAY;
  assert.equal(R.jobTotal(next).total, 60);
  assert.equal(bal(jobs), 41);
  assert.equal(R.creditRoom(next, 41), 59);
  next.items[0].price = 80; // price drops after credit was applied
  assert.equal(R.jobTotal(next).credit, 40); assert.equal(bal(jobs), 60);
});

test('credit runs out after 12 months, oldest first', () => {
  const jobs = [job('b', 300)], a = { ...ann, creditAdj: [{ at: T0 + 100 * DAY, amt: 20 }, { at: T0 + 110 * DAY, amt: -30 }] };
  assert.equal(bal(jobs, T0 + 120 * DAY, a), 40);
  assert.equal(bal(jobs, T0 + 366 * DAY, a), 20);
  assert.equal(bal(jobs, T0 + 470 * DAY, a), 0);
});

test('the friend discount is offered once, to a new client someone sent', () => {
  const q = job('b', 216, 0, { billing: { status: 'quote' } });
  assert.equal(R.canGetFriendOff(bob, q, [q]), true);
  assert.equal(R.canGetFriendOff({ ...bob, referredBy: null }, q, [q]), false);
  assert.equal(R.canGetFriendOff({ ...bob, membership: { active: true } }, q, [q]), false);
  assert.equal(R.canGetFriendOff(bob, q, [q, job('b', 300, -400)]), false);
});

test('a typed name links only when one client has it', () => {
  assert.equal(R.matchReferrer(' ann  LEE ', cs, 'b'), ann);
  assert.equal(R.matchReferrer('Ann', cs, 'b'), null);
  assert.equal(R.matchReferrer('Ann Lee', [...cs, { id: 'z', name: 'Ann Lee' }], 'b'), null);
});

test('thank-you reminders and the report count the referral', () => {
  const jobs = [job('b', 300)];
  assert.equal(R.rewardTasks(cs, jobs, T0 + DAY).length, 1);
  assert.equal(R.rewardTasks([ann, { ...bob, refThankedAt: 1 }], jobs, T0 + DAY).length, 0);
  const rep = R.rewardReport(cs, jobs, 0);
  assert.deepEqual([rep.top[0].name, rep.top[0].n, rep.revenue, rep.top[0].earned], ['Ann Lee', 1, 300, 50]);
});

test('the booking page sends who referred them, and all copies of the shared page match', async () => {
  const d = {}, store = { get: async k => d[k], setJSON: async (k, v) => { d[k] = v; } };
  const r = await bookingHandler(new Request('https://x/api/booking', { method: 'POST', body: JSON.stringify({ name: 'Bob', phone: '7705550123', date: '2027-01-05', time: '09:00', referredBy: 'Ann Lee' }) }), { store });
  assert.equal(r.status, 200); assert.equal(d.inbox[0].referredBy, 'Ann Lee');
  const core = t => { const a = t.indexOf('const PortalUI'); return t.slice(a, t.indexOf('\n})();', a)); };
  for (const f of ['index.html', 'book.html', 'portal.html']) assert.equal(core(read(f)), core(read('src/portal-core.js')), f);
});
