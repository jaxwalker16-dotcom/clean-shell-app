// Online booking: open times, one booking per time, prices worked out on the server, and approving in the CRM.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { bookingHandler, bookingDecideHandler, openDays, JANUARY } from '../netlify/functions/_booking.mjs';
import { priceBooking, PACKAGES, ADDONS } from '../netlify/functions/_bookmenu.mjs';
import { inboxHandler } from '../netlify/functions/_portal.mjs';
import { blobStore, scheduleReader, upsertSync } from '../cloudflare/d1.mjs';

function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a), async first() { return sql.prepare(q).get(...args) ?? null; }, async all() { return { results: sql.prepare(q).all(...args) }; },
    async run() { return { meta: { changes: Number(sql.prepare(q).run(...args).changes) } }; },
  });
  return { prepare: q => stmt(q), async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
const NOW = Date.parse('2026-12-23T22:00:00Z'); // Wednesday, 5 PM in Georgia
const env = { APP_KEY: 'k' };
const SITE = 'https://www.cleanshelldetailing.com';
function setup() {
  const db = fakeD1(), store = blobStore(db, 'portal'), pings = [];
  const deps = { store, load: scheduleReader(db), notify: async p => { pings.push(p); }, now: NOW };
  const post = (b, ip) => bookingHandler(new Request('https://x/api/booking', { method: 'POST', headers: { origin: SITE, ...(ip ? { 'cf-connecting-ip': ip } : {}) }, body: JSON.stringify(b) }), deps);
  const get = async () => (await bookingHandler(new Request('https://x/api/booking', { headers: { origin: SITE } }), deps)).json();
  const decide = b => bookingDecideHandler(new Request('https://x/api/booking-decide', { method: 'POST', headers: { 'x-app-key': 'k' }, body: JSON.stringify(b) }), { store, env });
  const inbox = async () => (await (await inboxHandler(new Request('https://x', { headers: { 'x-app-key': 'k' } }), { store, env })).json()).events;
  const sync = (s, id, rec) => upsertSync(db, [{ s, id, rec, at: Date.now() }], 1);
  return { post, get, decide, inbox, sync, pings };
}
const base = { pkg: 'basic-package', size: 'M', addons: [], date: '2026-12-27', start: '08:00', name: 'Sam Lee', phone: '(770) 555-0100', vehicle: '2021 CR-V', address: '1 Main St', city: 'Canton', utilities: 'yes' };
const rooms = (r, date) => r.days.find(d => d.date === date).windows.map(w => w.room);

test('offers the three arrival windows on Wednesdays, Thursdays, Fridays and Sundays, from tomorrow on', async () => {
  const r = await setup().get();
  assert.deepEqual(r.days.slice(0, 2).map(d => d.date), ['2026-12-24', '2026-12-27']); // the 25th is a Friday, but it's Christmas
  assert.ok(!r.days.some(d => d.date === '2027-01-01'));
  assert.ok(r.days.every(d => [0, 3, 4, 5].includes(new Date(d.date + 'T12:00:00Z').getUTCDay()) || JANUARY.openDates.includes(d.date)));
  assert.deepEqual(r.days[0].windows.map(w => w.start + '-' + w.end), ['08:00-09:00', '12:00-13:00', '16:00-17:00']);
  assert.ok(r.days[0].windows.every(w => w.room > 0));
});
test('jobs, networking and days off close times; the page never says why', async () => {
  const t = setup();
  await t.sync('jobs', 'j1', { id: 'j1', date: '2026-12-27', time: '10:00', duration: 3, customer: 'Private Name' });
  await t.sync('network', 'n1', { id: 'n1', date: '2026-12-16', time: '08:30', duration: 60, repeat: 'biweekly' });
  await t.sync('kv', 'settings', { offDates: ['2027-01-03'], extraDates: ['2027-01-01'] });
  const r = await t.get();
  assert.deepEqual(rooms(r, '2026-12-27'), [120, 480, 300]); // 8 AM: only 2 hours before the 10:00 job; noon: free once it ends at 1
  assert.equal(rooms(r, '2026-12-30')[0], 30);
  assert.ok(!r.days.some(d => d.date === '2027-01-03'));
  assert.ok(r.days.some(d => d.date === '2027-01-01')); // switched on by hand
  assert.ok(!JSON.stringify(r).includes('Private Name'));
});
test('a short job leaves noon open, a long one takes it', () => {
  const day = mins => openDays({ data: { jobs: [], network: [], settings: {} }, holds: [{ status: 'pending', date: '2026-12-27', start: '08:00', end: '09:00', mins }], now: NOW }).days.find(d => d.date === '2026-12-27').windows.map(w => w.room > 0);
  assert.deepEqual(day(210), [false, true, true]);
  assert.deepEqual(day(360), [false, false, true]);
  assert.deepEqual(day(600), [false, false, false]);
});
test('a booking is priced on the server, reaches the CRM and pings the phone', async () => {
  const t = setup();
  const r = await t.post({ ...base, addons: ['glass-ceramic-coating'], heard: 'Friend or family', referredBy: 'Ann Lee', total: 1, price: 1 });
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), SITE);
  const [ev] = await t.inbox();
  assert.equal(ev.type, 'booking'); assert.equal(ev.total, 352); assert.equal(ev.mins, 255); assert.equal(ev.timeEnd, '09:00'); assert.equal(ev.heard, 'Friend or family'); assert.equal(ev.referredBy, 'Ann Lee');
  assert.equal(ev.id, (await r.json()).id);
  assert.equal(t.pings.length, 1); assert.equal(t.pings[0].url, '/#/request/' + ev.id);
  assert.match(t.pings[0].body, /Sam Lee · Basic Package · Sun, Dec 27, 8 to 9 AM · \$352/);
});
test('two people asking for the same time at once: only one gets it', async () => {
  const t = setup();
  const rs = await Promise.all([t.post(base), t.post({ ...base, phone: '7705550101' })]);
  assert.deepEqual(rs.map(r => r.status).sort(), [200, 409]);
  assert.equal((await t.inbox()).length, 1);
  assert.ok((await rs.find(r => r.status === 409).json()).days.length);
});
test('declining frees the time; approving keeps it until the job takes over', async () => {
  const t = setup(), room = async () => rooms(await t.get(), '2026-12-27')[0];
  const { id } = await (await t.post(base)).json();
  assert.equal(await room(), 0);
  await t.decide({ id, status: 'declined' }); assert.ok(await room() > 0);
  const b = await (await t.post(base)).json();
  await t.decide({ id: b.id, status: 'approved', jobId: 'jb' }); assert.equal(await room(), 0);
  const job = { id: 'jb', date: '2026-12-27', time: '08:00', duration: 3.5, arrive: { from: '08:00', to: '09:00' } };
  await t.sync('jobs', 'jb', job); assert.equal(await room(), 0);
  await t.sync('jobs', 'jb', { ...job, date: '2026-12-30' }); assert.ok(await room() > 0); // moved
  await t.sync('jobs', 'jb', null); assert.ok(rooms(await t.get(), '2026-12-30')[0] > 0); // deleted
});
test('bad or made-up requests are turned away', async () => {
  const t = setup(), code = async p => (await t.post({ ...base, ...p })).status;
  assert.equal(await code({ date: '2026-12-28' }), 409); // Monday
  assert.equal(await code({ date: '2026-12-25' }), 409);
  assert.equal(await code({ start: '09:00' }), 409);
  assert.equal(await code({ pkg: 'protection-package', start: '16:00' }), 409); // wouldn't finish by 9 PM
  assert.equal(await code({ pkg: 'exo-v5', start: '12:00' }), 409); // coatings start in the morning
  assert.equal(await code({ pkg: 'nope' }), 400);
  assert.equal(await code({ addons: 'x' }), 400);
  assert.equal(await code({ pkg: 'protection-package', addons: ['leather-protection'] }), 400); // already included
  assert.equal(await code({ pkg: 'premium-interior', offer: true }), 400);
  assert.equal(await code({ phone: '123' }), 400);
  assert.equal(await code({ website: 'spam' }), 200);
  assert.equal((await t.inbox()).length, 0);
});
test('one visitor can only hold a few times, and the switch in the CRM turns booking off', async () => {
  const t = setup(), days = ['2026-12-27', '2026-12-30', '2027-01-03', '2027-01-06'], got = [];
  for (const [i, date] of days.entries()) got.push((await t.post({ ...base, date, phone: '770555020' + i }, '1.2.3.4')).status);
  assert.deepEqual(got, [200, 200, 200, 429]);
  const o = setup(); await o.sync('kv', 'settings', { booking: { on: false } });
  assert.equal((await o.get()).on, false); assert.equal((await o.post(base)).status, 503);
});
test('the menu adds up', () => {
  for (const p of PACKAGES) for (const a of p.add) { assert.ok(ADDONS.some(x => x.id === a), a); assert.ok(priceBooking({ pkg: p.id, size: 'L', addons: [a] }), p.id + ' + ' + a); }
  assert.equal(priceBooking({ pkg: 'basic-package', size: 'S', offer: true }).total, 119);
  assert.equal(priceBooking({ pkg: 'trim-restoration', size: 'L', trim: 'S' }).total, 59);
});
test('deciding needs the app key, and the app and server agree on the default days and windows', async () => {
  const r = await bookingDecideHandler(new Request('https://x', { method: 'POST', body: '{}' }), { store: {}, env }); assert.equal(r.status, 401);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const cfg = new Function('Settings', html.slice(html.indexOf('const BookCfg = {'), html.indexOf('function onlineSettingsHtml')) + '; return BookCfg.get();')({ get: () => ({}) });
  const { DEFAULTS } = await import('../netlify/functions/_booking.mjs');
  assert.deepEqual([cfg.bookDays, cfg.windows], [DEFAULTS.bookDays, DEFAULTS.windows]);
});

test("Jax's January 2027 days, the same before and after the app saves them", async () => {
  const want = ['03', '06', '07', '08', '09', '13', '14', '15', '16', '20', '21', '22', '23', '27', '28', '29', '31'];
  const jan = r => r.days.filter(d => d.date.startsWith('2027-01')).map(d => d.date.slice(8));
  const t = setup();
  assert.deepEqual(jan(await t.get()), want);
  await t.sync('kv', 'settings', { booking: { bookDays: [0, 3, 5] } }); // days saved earlier don't hide Thursdays
  assert.deepEqual(jan(await t.get()), want);
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  let s = { booking: { bookDays: [0, 3, 5] }, offDates: ['2027-02-05'] };
  const Settings = { get: () => s, set: p => { s = { ...s, ...p }; } };
  const apply = new Function('Settings', html.slice(html.indexOf('const BookCfg = {'), html.indexOf('function onlineSettingsHtml')) + '; return applyJanuary;')(Settings);
  assert.equal(apply(), true); assert.equal(apply(), false);
  await t.sync('kv', 'settings', s);
  const r = await t.get();
  assert.deepEqual(jan(r), want);
  assert.ok(!r.days.some(d => d.date === '2027-02-05')); // a day off set by hand is kept
  s = { ...s, offDates: s.offDates.filter(k => k !== '2027-01-10') }; await t.sync('kv', 'settings', s);
  assert.ok((await t.get()).days.some(d => d.date === '2027-01-10')); // once saved, the CRM can change them
});
