// Tap to Pay through the Square app: the charge link the CRM opens, and the result hand-off back to it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { payResultHandler, okState, PAY_TTL } from '../netlify/functions/_pay.mjs';
import { blobStore } from '../cloudflare/d1.mjs';
import worker from '../cloudflare/worker.mjs';

// ---- charge link ----
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function squareChargeUrl('), end = html.indexOf('const SqPending');
const squareChargeUrl = new Function(html.slice(start, end) + '; return squareChargeUrl;')();
const args = { appId: 'sq0idp-ABC', cents: 18500, state: 'abcdefghijklmnopqrstuvwx', note: 'Clean Shell Detailing · Full detail; wax', callback: 'https://crm.example/square-done.html' };

const ios = squareChargeUrl(args);
assert.ok(ios.startsWith('square-commerce-v1://payment/create?data='));
const d = JSON.parse(decodeURIComponent(ios.split('data=')[1]));
assert.deepEqual(d.amount_money, { amount: 18500, currency_code: 'USD' });
assert.equal(d.client_id, 'sq0idp-ABC'); assert.equal(d.version, '1.3'); assert.equal(d.state, args.state);
assert.equal(d.callback_url, args.callback); assert.deepEqual(d.options.supported_tender_types, ['CREDIT_CARD']);

const and = squareChargeUrl({ ...args, android: true });
assert.ok(and.startsWith('intent:#Intent;action=com.squareup.pos.action.CHARGE;package=com.squareup;'));
assert.ok(and.endsWith(';end'));
assert.ok(and.includes('i.com.squareup.pos.TOTAL_AMOUNT=18500;'));
assert.ok(and.includes('S.com.squareup.pos.REQUEST_METADATA=' + args.state + ';'));
assert.ok(and.includes('S.com.squareup.pos.WEB_CALLBACK_URI=' + encodeURIComponent(args.callback) + ';'));
// the note's ";" can't break the intent apart
assert.ok(!decodeURIComponent(and.split('NOTE=')[1].split(';')[0]).includes('S.com'));
assert.ok(and.split('NOTE=')[1].split(';')[0].includes('%3B'));

// ---- result hand-off ----
const db = new DatabaseSync(':memory:');
const stmt = (q, args = []) => ({
  bind: (...a) => stmt(q, a),
  async first() { return db.prepare(q).get(...args) ?? null; },
  async all() { return { results: db.prepare(q).all(...args) }; },
  async run() { return { meta: { changes: Number(db.prepare(q).run(...args).changes) } }; },
});
const D1 = { prepare: q => stmt(q), async batch(list) { const out = []; for (const x of list) out.push(await x.run()); return out; } };
const store = blobStore(D1, 'portal');
const S = 'abcdefghijklmnopqrstuvwx';
const post = (body, now) => payResultHandler(new Request('https://crm/api/pay-result', { method: 'POST', body: JSON.stringify(body) }), { store, now });
const get = async (state, now) => (await payResultHandler(new Request('https://crm/api/pay-result?state=' + state), { store, now })).json();

assert.ok(okState(S)); assert.ok(!okState('short')); assert.ok(!okState('../../etc/passwd/xxxxxxxx'));
assert.equal((await post({ state: 'bad' })).status, 400);
assert.deepEqual(await get(S), { found: false });
assert.equal((await post({ state: S, status: 'ok', transactionId: 'TX<script>1', clientTransactionId: 'C1' }, () => 1000)).status, 200);
let r = await get(S, () => 2000);
assert.equal(r.found, true); assert.equal(r.status, 'ok'); assert.equal(r.transactionId, 'TXscript1');
// first result wins: a reload of the page with a different outcome doesn't overwrite it
await post({ state: S, status: 'error', errorCode: 'payment_canceled' }, () => 3000);
assert.equal((await get(S, () => 4000)).status, 'ok');
// old results expire
assert.deepEqual(await get(S, () => 1000 + PAY_TTL + 1), { found: false });
// canceled
const S2 = 'zyxwvutsrqponmlkjihgfedc';
await post({ state: S2, status: 'error', errorCode: 'payment_canceled' });
r = await get(S2); assert.equal(r.status, 'error'); assert.equal(r.errorCode, 'payment_canceled');

// ---- wired into the Cloudflare Worker ----
const env = { DB: D1, ASSETS: { fetch: () => new Response('asset') } };
const wr = await worker.fetch(new Request('https://crm/api/pay-result?state=' + S2), env);
assert.equal((await wr.json()).status, 'error');
console.log('square tap to pay ok');
