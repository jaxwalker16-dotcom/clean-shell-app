// Ladder at /ladder/: connecting phones, sync, the job calendar, the forecast and the daily alerts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { execFileSync } from 'node:child_process';
import worker from '../cloudflare/worker.mjs';
import { upsertSync, blobStore } from '../cloudflare/d1.mjs';
import { linkHandler, inviteHandler, jobList, forecast, geoHandler, pushHandler, dueAlerts, ladderAlerts, cleanLoc, localNow } from '../cloudflare/ladder.mjs';

export function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  const run = (q, a) => /^\s*SELECT/i.test(q) ? { results: sql.prepare(q).all(...a) } : { meta: { changes: Number(sql.prepare(q).run(...a).changes) } };
  const stmt = (q, a = []) => ({ bind: (...x) => stmt(q, x), first: async () => sql.prepare(q).get(...a) ?? null, all: async () => ({ results: sql.prepare(q).all(...a) }), run: async () => run(q, a), _run: () => run(q, a) });
  return { prepare: q => stmt(q), async batch(l) { sql.exec('BEGIN'); try { const o = l.map(s => s._run()); sql.exec('COMMIT'); return o; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
}
const env = { DB: fakeD1(), APP_KEY: 'test-app-key-123' };
const call = async (path, { token, key, body } = {}) => {
  const r = await worker.fetch(new Request('https://x.test/api/' + path, { method: body ? 'POST' : 'GET', headers: { ...(token ? { 'x-ladder-token': token } : {}), ...(key ? { 'x-app-key': key } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: r.status, ...(await r.json()) };
};
const days = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

// ---- connecting phones ----
for (const p of ['ladder-data', 'ladder-jobs', 'ladder-weather', 'ladder-geo?q=canton', 'ladder-push']) assert.equal((await call(p)).status, 401, p + ' needs a login');
assert.equal((await call('ladder-link', { key: 'wrong', body: {} })).status, 401);
const jax = await call('ladder-link', { key: env.APP_KEY, body: {} });
assert.equal(jax.role, 'jax');
assert.equal((await call('ladder-jobs', { key: env.APP_KEY })).status, 401, 'the app key alone does not open Ladder');
const inv = await call('ladder-invite', { token: jax.token, body: { role: 'partner' } });
assert.match(inv.code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
const amory = await call('ladder-link', { body: { code: inv.code.toLowerCase().replace('-', ' ') } });
assert.equal(amory.role, 'partner');
assert.equal((await call('ladder-link', { body: { code: inv.code } })).status, 401, 'a code works once');
assert.equal((await call('ladder-invite', { token: amory.token, body: {} })).status, 401, 'only Jax can add phones');
{
  const post = (h, b, now) => [new Request('https://x.test/', { method: 'POST', headers: h, body: JSON.stringify(b) }), env, now];
  const c = await (await inviteHandler(...post({ 'x-ladder-token': jax.token }, {}, 1000))).json();
  assert.equal((await linkHandler(...post({}, { code: c.code }, 1000 + 864e5 + 1))).status, 401, 'a code runs out after a day');
}

// ---- sync ----
await call('ladder-data', { token: jax.token, body: { k: 'ladder4', v: 'one', t: 100 } });
let d = await call('ladder-data?since=0', { token: amory.token });
assert.deepEqual(d.docs, [{ id: 'ladder4', v: 'one', t: 100 }]);
assert.deepEqual((await call('ladder-data?since=' + d.now, { token: amory.token })).docs, [], 'nothing new');
assert.equal((await call('ladder-data', { token: amory.token, body: { k: 'ladder4', v: 'old', t: 50 } })).kept, 'newer');
await call('ladder-data', { token: amory.token, body: { k: 'ladder4', v: 'two', t: 200 } });
d = await call('ladder-data?since=' + d.now, { token: jax.token });
assert.equal(d.docs[0].v, 'two');
for (const k of ['ladder-token', 'ladderwho', 'jobs', 'ladder/../x']) assert.equal((await call('ladder-data', { token: jax.token, body: { k, v: 'x', t: 1 } })).status, 400, k);

// ---- jobs ----
const today = localNow(Date.now()).date;
await upsertSync(env.DB, [
  { s: 'jobs', id: 'j1', at: 1, rec: { date: today, time: '13:30', duration: 2.5, customer: 'Test Person', vehicle: 'Truck', city: 'Canton', phone: '555', address: 'Secret St', status: 'Scheduled' } },
  { s: 'jobs', id: 'j2', at: 1, rec: { date: today, customer: 'No Time' } },
  { s: 'jobs', id: 'j3', at: 1, rec: null },
  { s: 'jobs', id: 'j4', at: 1, rec: { date: days(today, -200), time: '09:00', customer: 'Old' } },
  { s: 'network', id: 'n1', at: 1, rec: { id: 'n1', name: 'Coffee group', date: days(today, -7), time: '08:00', duration: 90, repeat: 'weekly' } },
], 1);
const jj = (await call('ladder-jobs', { token: jax.token })).jobs, ja = (await call('ladder-jobs', { token: amory.token })).jobs;
assert.deepEqual(jj.filter(j => j.k === 'job'), [
  { id: 'j2', date: today, s: 540, e: 720, k: 'job', done: false, any: true, t: 'No Time', c: '' },
  { id: 'j1', date: today, s: 810, e: 960, k: 'job', done: false, t: 'Test Person, Truck', c: 'Canton' }]);
assert.ok(jj.some(j => j.k === 'net' && j.date === today && j.s === 480 && j.e === 570), 'weekly networking repeats');
assert.ok(!/555|Secret/.test(JSON.stringify(jj)), 'no phone or address');
assert.ok(ja.length === jj.length && !/Test|Truck|Canton|Coffee/.test(JSON.stringify(ja)), 'the partner sees times only');
assert.deepEqual(jobList({ jobs: [], network: [] }, today, 'jax'), []);

// ---- forecast ----
const T0 = Date.parse('2027-03-12T15:00:00Z'), LOC = ['Holly Springs, Georgia', 34.17, -84.5, 'America/New_York'];
// Made-up Open-Meteo answer: clear and dry unless `wet` names a date. Skips 2 AM on March 14, as a spring clock change does.
function mock({ wet = [], fail = '' } = {}) {
  const calls = [];
  const f = async (url, o = {}) => {
    const u = new URL(url); calls.push(url);
    if (fail && u.hostname.startsWith(fail)) return new Response('no', { status: 500 });
    if (u.hostname.startsWith('geocoding')) return Response.json({ results: [{ name: 'Canton', admin1: 'Georgia', latitude: 34.2368, longitude: -84.4908, timezone: 'America/New_York' }] });
    if (u.hostname === 'api.weather.gov') return Response.json({ features: [{ properties: { event: 'Wind Advisory', headline: 'Wind Advisory until 7 PM', ends: 'x' } }] });
    if (!u.hostname.endsWith('open-meteo.com')) return new Response('', { status: 201 });
    const n = u.searchParams.get('latitude').split(',').length, names = u.searchParams.get('hourly').split(','), time = [];
    const from = days(localNow(f.now || T0).date, -2);
    for (let i = 0; i < +u.searchParams.get('forecast_days') + 2; i++) for (let h = 0; h < 24; h++) { const k = days(from, i); if (!(k === '2027-03-14' && h === 2)) time.push(`${k}T${String(h).padStart(2, '0')}:00`); }
    const val = { cloud_cover: 5, precipitation_probability: 0, wind_speed_10m: 4, apparent_temperature: 62, relative_humidity_2m: 45, precipitation: 0, us_aqi: 30 };
    const bad = { cloud_cover: 100, precipitation_probability: 95, precipitation: .3 };
    return Response.json(Array.from({ length: n }, () => ({ hourly: { time, ...Object.fromEntries(names.map(x => [x, time.map(t => wet.includes(t.slice(0, 10)) && x in bad ? bad[x] : val[x])])) } })));
  };
  f.calls = calls; return f;
}
{
  const f = mock({ wet: ['2027-03-15'] }), w = await forecast(env, LOC, { now: T0, fetchImpl: f });
  assert.equal(w.pts.home.start, '2027-03-10');
  assert.ok(Object.keys(w.pts).length > 5, 'nearby spots too');
  const at = (k, h) => ((Date.parse(k) - Date.parse('2027-03-10')) / 864e5) * 24 + h;
  assert.equal(w.pts.home.cloud[at('2027-03-14', 2)], null);
  assert.equal(w.pts.home.cloud[at('2027-03-15', 0)], 100, 'the clock change does not shift later days');
  assert.equal(w.pts.home.cloud[at('2027-03-14', 23)], 5);
  assert.equal(w.warnings[0].t, 'Wind Advisory');
  assert.ok(!f.calls.some(u => /holly|jax|ladder/i.test(u)), 'nothing personal goes out');
  const n = f.calls.length; await forecast(env, LOC, { now: T0 + 6e5, fetchImpl: f }); assert.equal(f.calls.length, n, 'kept for an hour');
  assert.equal((await forecast(env, LOC, { now: T0 + 2 * 36e5, fetchImpl: mock({ fail: 'api.open' }) })).at, T0, 'falls back to the last forecast');
  await assert.rejects(forecast(env, LOC, { now: T0 + 20 * 36e5, fetchImpl: mock({ fail: 'api.open' }) }), 'but not to one that is half a day old');
  assert.equal((await forecast(env, LOC, { now: T0 + 20 * 36e5, fetchImpl: Object.assign(mock({ fail: 'air' }), { now: T0 + 20 * 36e5 }) })).pts.home.air, null, 'works without air quality');
  const g = await (await geoHandler(new Request('https://x.test/?q=canton', { headers: { 'x-ladder-token': jax.token } }), env, { fetchImpl: mock() })).json();
  assert.deepEqual(g.places, [['Canton, Georgia', 34.24, -84.49, 'America/New_York']]);
  for (const l of [null, ['x', 'a', 1, 'UTC'], ['x', 91, 1, 'UTC'], ['x', 1, 1, 'Nope/Zone']]) assert.equal(cleanLoc(l), null);
}

// ---- alerts ----
const hike = { id: 'g1', t: 'h', nm: 'Hiking', ic: 'hike', sk: 'hike', win: 'day', hrs: 3, lead: 1, min: 70, spots: ['home'], days: [0, 1, 2, 3, 4, 5, 6], lim: { rain: [null, 20], temp: [45, 85] }, skip: [], spot: '' };
const state = (o = {}) => ({ sl: [], my: [], evs: {}, gs: { loc: LOC, wk: 8, we: 8, late: 23, at: 9, far: 120 }, gd: [hike], p: [{ id: 'hike', cat: 'hobbies', name: 'Hiking', goals: [{ id: 'pm', pk: 'month', type: 'group', kids: [{ id: 'h', name: 'Go on a hike', type: 'count', per: 'month', goal: 2, logs: [], kids: [], ...o }] }] }] });
{
  const W = async (wet, now = T0) => forecast({ DB: fakeD1() }, LOC, { now, fetchImpl: Object.assign(mock({ wet }), { now }) });
  const X = (S, WX, TD, x = {}) => ({ S, TD, HR: 9, WX, JOBS: [], ...x });
  const dry = await W([]);
  let mem = {}, n = 0, k = '2027-03-12', first = null;
  for (let i = 0; i < 8; i++, k = days(k, 1)) { const r = dueAlerts(X(state(), dry, k), mem); mem = r.mem; n += r.out.length; first = first || r.out[0]; }
  assert.equal(n, 2, 'never more alerts than days asked for');
  assert.match(first.title, /^Hiking: .+ looks (great|good)/);
  const [day] = Object.values(mem.sent).map(x => x.d), before = { sent: { ['g1|' + day]: { w: 'g1', d: day } } };
  const r = dueAlerts(X(state(), await W([day]), days(day, -1)), before);
  assert.match(r.out[0].title, /is off$/); assert.match(r.out[0].body, /Next best is/);
  assert.ok(!dueAlerts(X(state(), await W([day]), days(day, -1)), r.mem).out.some(o => /off$/.test(o.title)), 'told once');
  const full = [{ id: 'a', date: day, s: 480, e: 1320 }];
  assert.match(dueAlerts(X(state(), dry, days(day, -1), { JOBS: full }), before).out[0].body, /Something else is on your calendar/);
  assert.ok(!dueAlerts(X(state(), dry, days(day, -1), { JOBS: full, other: true }), before).out.some(o => /off$/.test(o.title)), 'someone else’s jobs do not count');
  assert.deepEqual(dueAlerts(X(state(), null, '2027-03-12'), {}).out, [], 'no forecast, no alert');
}
{
  const e2 = { DB: fakeD1(), APP_KEY: 'k' }, st = blobStore(e2.DB, 'ladder');
  const kp = (await import('node:crypto')).createECDH('prime256v1'); kp.generateKeys();
  await st.setJSON('subs/jax', [{ endpoint: 'https://push.test/1', keys: { p256dh: kp.getPublicKey('base64url'), auth: Buffer.alloc(16, 1).toString('base64url') } }]);
  await st.setJSON('kv/ladder4', { v: JSON.stringify(state()), t: 1, srv: 1 });
  const f = mock(), at = h => ({ now: Date.parse(`2027-03-12T${h}:00Z`), fetchImpl: f });
  assert.equal(await ladderAlerts(e2, at('12:00')), 0, 'not before the chosen hour');
  assert.equal(f.calls.length, 0);
  const sent = await ladderAlerts(e2, at('14:15')); assert.ok(sent >= 1, 'sends at 9 AM');
  assert.equal(await ladderAlerts(e2, at('14:30')), 0, 'once a day');
}

// ---- the pages ----
{
  const at = p => new URL('../ladder/' + p, import.meta.url), old = ['index.html', 'amory/index.html', 'version.json'].map(p => readFileSync(at(p), 'utf8'));
  execFileSync(process.execPath, [at('build.mjs').pathname]);
  assert.deepEqual(['index.html', 'amory/index.html', 'version.json'].map(p => readFileSync(at(p), 'utf8')), old, 'run node ladder/build.mjs after changing Ladder');
}
console.log('ladder tests passed');
