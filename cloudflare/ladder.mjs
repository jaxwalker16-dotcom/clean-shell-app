// Ladder (the personal tracker at /ladder/): keeps its data in sync between two phones, passes the job calendar over,
// fetches the real forecast and sends the "good day" alerts. Everything here needs a Ladder login (see link below);
// the CRM's app key is only used once, to connect Jax's own phone.
import crypto from 'node:crypto';
import { blobStore, scheduleReader, authed } from './d1.mjs';
import { occurs } from '../netlify/functions/_booking.mjs';
import { sendPush, vapid } from '../netlify/functions/_leads.mjs';
import '../ladder/engine.js';

const Engine = globalThis.GoodDaysEngine;
const TZ = 'America/New_York', DAY = 864e5, HOUR = 36e5;
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (s, n) => String(s ?? '').slice(0, n);
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const store = env => blobStore(env.DB, 'ladder');
const body = async req => (await req.json().catch(() => null)) || {};
const bad = (e, s = 400) => json({ error: e }, s);

// ---- who is asking ----
// Tokens are stored only as hashes: tok/<hash> = { role: 'jax' | 'partner', at }.
export async function whoIs(req, env) {
  const t = req.headers.get('x-ladder-token') || '';
  if (t.length < 30 || t.length > 100) return null;
  const r = await store(env).get('tok/' + hash(t), { type: 'json' });
  return r && (r.role === 'jax' || r.role === 'partner') ? r.role : null;
}
async function newToken(env, role) {
  const t = crypto.randomBytes(24).toString('base64url');
  await store(env).setJSON('tok/' + hash(t), { role, at: Date.now() });
  return t;
}
// Pairing codes: 10 characters without look-alikes, good for one phone and 24 hours.
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const tidy = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// POST { code } with a pairing code, or the CRM's app key in x-app-key. Returns this phone's own login.
export async function linkHandler(req, env, now = Date.now()) {
  if (req.method !== 'POST') return bad('POST only', 405);
  if (req.headers.get('x-app-key')) return authed(req, env) ? json({ token: await newToken(env, 'jax'), role: 'jax' }) : bad('That app key or code didn’t work', 401);
  const st = store(env), c = tidy((await body(req)).code), key = 'code/' + hash(c);
  const r = c.length === 10 ? await st.getWithMetadata(key, { type: 'json' }) : null;
  if (!r || !r.data || r.data.used || r.data.until < now) return bad('That app key or code didn’t work', 401);
  // Mark it used first, so two phones can't both get in with one code.
  if (!(await st.setJSON(key, { used: true, until: 0 }, { onlyIfMatch: r.etag })).modified) return bad('That code was just used', 401);
  return json({ token: await newToken(env, r.data.role), role: r.data.role });
}
// POST { role } from Jax's phone: a code for another phone.
export async function inviteHandler(req, env, now = Date.now()) {
  if (req.method !== 'POST') return bad('POST only', 405);
  if (await whoIs(req, env) !== 'jax') return bad('Only Jax’s phone can add another one', 401);
  const role = (await body(req)).role === 'jax' ? 'jax' : 'partner';
  const code = Array.from({ length: 10 }, () => ABC[crypto.randomInt(ABC.length)]).join('');
  await store(env).setJSON('code/' + hash(code), { role, until: now + DAY });
  return json({ code: code.slice(0, 5) + '-' + code.slice(5), role });
}

// ---- synced data: one entry per saved key, the newer copy wins ----
const okKey = k => /^ladder[a-z0-9-]{0,60}$/.test(k || '') && !['ladderwho', 'ladder-meta', 'ladder-synced', 'ladder-token', 'ladder-cache'].includes(k);
export async function dataHandler(req, env, now = Date.now()) {
  if (!await whoIs(req, env)) return bad('Not connected', 401);
  const st = store(env);
  if (req.method === 'GET') {
    const since = +new URL(req.url).searchParams.get('since') || 0, rev = +(await st.get('rev')) || 0;
    if (since && rev <= since) return json({ now: since, docs: [] });
    const docs = [];
    for (const k of await st.keys('kv/')) { const d = await st.get(k, { type: 'json' }); if (d && d.srv >= since - 1e4) docs.push({ id: k.slice(3), v: d.v, t: d.t }); }
    return json({ now: rev, docs });
  }
  if (req.method !== 'POST') return bad('GET or POST', 405);
  const b = await body(req);
  if (!okKey(b.k) || typeof b.v !== 'string' || !(+b.t > 0)) return bad('Bad entry');
  if (b.v.length > 1e6) return bad('Too big', 413);
  for (let i = 0; i < 6; i++) {
    const cur = await st.getWithMetadata('kv/' + b.k, { type: 'json' });
    if (cur && cur.data && cur.data.t > +b.t) return json({ ok: true, kept: 'newer' });
    const srv = Math.max(now, (+(await st.get('rev')) || 0) + 1);
    const w = await st.setJSON('kv/' + b.k, { v: b.v, t: +b.t, srv }, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (w.modified) { await st.set('rev', String(srv)); return json({ ok: true }); }
  }
  return bad('Busy, try again', 503);
}

// ---- jobs from the CRM ----
const toMin = t => { const [h, m] = String(t || '').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const addDays = (k, n) => new Date(Date.parse(k + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
export function localNow(now, tz = TZ) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' }).formatToParts(new Date(now)).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: +p.hour };
}
// Only what a calendar needs. The partner's phone gets the times but no customer names or places.
export function jobList(data, today, role) {
  const from = addDays(today, -31), to = addDays(today, 120), out = [];
  const name = (t, c) => role === 'jax' ? { t: clip(t, 80), c: clip(c, 60) } : { t: 'Working', c: '' };
  for (const { id, rec: j } of data.jobs) {
    if (!j || !/^\d{4}-\d\d-\d\d$/.test(j.date || '') || j.date < from || j.date > to) continue;
    const s = toMin(j.time || '09:00');
    out.push({ id: clip(id, 120), date: j.date, s, e: s + Math.round((+j.duration || 3) * 60), k: 'job', done: j.status === 'Done', ...(j.time ? {} : { any: true }), ...name([j.customer, j.vehicle].filter(Boolean).join(', ') || 'Job', j.city) });
  }
  for (const e of data.network) {
    if (!e.time || e.active === false) continue;
    for (let k = from; k <= to; k = addDays(k, 1)) if (occurs(e, k)) { const s = toMin(e.time); out.push({ id: clip(e.id, 100) + k, date: k, s, e: s + (+e.duration || 60), k: 'net', ...name(e.name || 'Networking', '') }); }
  }
  return out.sort((a, b) => a.date === b.date ? a.s - b.s : a.date < b.date ? -1 : 1);
}
export async function jobsHandler(req, env, now = Date.now()) {
  const role = await whoIs(req, env);
  if (!role) return bad('Not connected', 401);
  return json({ jobs: jobList(await scheduleReader(env.DB)(), localNow(now).date, role), at: now });
}

// ---- forecast: Open-Meteo (weather and air quality) and the National Weather Service (warnings) ----
const UA = { 'user-agent': 'ladder-personal-tracker', accept: 'application/json' };
const round = x => Math.round(x * 100) / 100;
export function cleanLoc(l) {
  const lat = +(l && l[1]), lon = +(l && l[2]), tz = String(l && l[3] || '');
  if (!l || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 66 || Math.abs(lon) > 180) return null;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); } catch { return null; }
  return [clip(l[0], 80), round(lat), round(lon), tz];
}
// Local hours into slots of 24 a day, so a clock change can't shift the rest of the week.
function slots(times, start, vals) {
  const out = [];
  (times || []).forEach((t, i) => { const d = Math.round((Date.parse(t.slice(0, 10)) - Date.parse(start)) / DAY); if (d >= 0) out[d * 24 + +t.slice(11, 13)] = vals ? vals[i] ?? null : null; });
  return Array.from(out, x => x ?? null);
}
async function getJson(f, url) {
  const r = await f(url, { headers: UA, signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(new URL(url).host + ' HTTP ' + r.status);
  return r.json();
}
export async function forecast(env, loc, { now = Date.now(), fetchImpl = (...a) => fetch(...a) } = {}) {
  const st = store(env), key = `wx/${loc[1]},${loc[2]}`, old = await st.get(key, { type: 'json' });
  if (old && now - old.at < HOUR) return old;
  const X = { S: { gs: { loc }, p: [], gd: [], my: [] }, TD: localNow(now, loc[3]).date, HR: 0 }, G = Engine(X);
  const pts = [{ id: 'home', lat: loc[1], lon: loc[2] }, ...G.near().filter(p => p.id !== 'home').map(p => ({ id: p.id, lat: p.lat, lon: p.lon }))];
  const q = `latitude=${pts.map(p => p.lat).join(',')}&longitude=${pts.map(p => p.lon).join(',')}&timezone=${encodeURIComponent(loc[3])}`;
  try {
    const [wx, air, warn] = await Promise.all([
      getJson(fetchImpl, `https://api.open-meteo.com/v1/forecast?${q}&hourly=apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,cloud_cover,wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&forecast_days=16&past_days=2`),
      getJson(fetchImpl, `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=us_aqi&forecast_days=7&past_days=2`).catch(() => null),
      getJson(fetchImpl, `https://api.weather.gov/alerts/active?point=${loc[1]},${loc[2]}`).catch(() => null),
    ]);
    const W = [].concat(wx), A = air ? [].concat(air) : [], out = {};
    pts.forEach((p, i) => {
      const h = W[i] && W[i].hourly; if (!h || !Array.isArray(h.time) || !h.time.length) return;
      const start = h.time[0].slice(0, 10), v = n => slots(h.time, start, h[n]), a = A[i] && A[i].hourly;
      out[p.id] = { start, cloud: v('cloud_cover'), rain: v('precipitation_probability'), wind: v('wind_speed_10m'), temp: v('apparent_temperature'), hum: v('relative_humidity_2m'), inch: v('precipitation'), air: a ? slots(a.time, start, a.us_aqi) : null };
    });
    if (!out.home) throw new Error('No forecast in the answer');
    const warnings = ((warn && warn.features) || []).map(f => f.properties || {}).filter(p => p.event).slice(0, 4).map(p => ({ t: clip(p.event, 80), h: clip(p.headline, 200), until: clip(p.ends || p.expires, 40) }));
    const fresh = { at: now, pts: out, warnings };
    await st.setJSON(key, fresh);
    return fresh;
  } catch (e) {
    console.error('ladder forecast', e && e.message);
    // An older forecast beats none, for half a day.
    if (old && now - old.at < 12 * HOUR) return old;
    throw e;
  }
}
export async function weatherHandler(req, env, opts) {
  if (!await whoIs(req, env)) return bad('Not connected', 401);
  const q = new URL(req.url).searchParams, loc = cleanLoc([q.get('name'), q.get('lat'), q.get('lon'), q.get('tz')]);
  if (!loc) return bad('Bad place');
  try { return json(await forecast(env, loc, opts)); } catch { return bad('The forecast service didn’t answer', 502); }
}
// Find a town by name.
export async function geoHandler(req, env, { fetchImpl = (...a) => fetch(...a) } = {}) {
  if (!await whoIs(req, env)) return bad('Not connected', 401);
  const name = clip(new URL(req.url).searchParams.get('q'), 80).trim();
  if (name.length < 2) return bad('Type a town');
  try {
    const r = await getJson(fetchImpl, `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name.split(',')[0])}&count=10&language=en&format=json`);
    return json({ places: (r.results || []).map(x => cleanLoc([[x.name, x.admin1 || x.country].filter(Boolean).join(', '), x.latitude, x.longitude, x.timezone])).filter(Boolean) });
  } catch { return bad('The town search didn’t answer', 502); }
}

// ---- phone alerts ----
// Each person has their own list of phones; the key pair is shared.
const subsFor = (env, role) => { const s = store(env), k = x => x === 'push-subs' ? 'subs/' + role : x; return { get: (a, o) => s.get(k(a), o), setJSON: (a, v, o) => s.setJSON(k(a), v, o) }; };
const page = role => role === 'partner' ? '/ladder/amory/' : '/ladder/';
export async function pushHandler(req, env, { fetchImpl = (...a) => fetch(...a) } = {}) {
  const role = await whoIs(req, env);
  if (!role) return bad('Not connected', 401);
  const st = subsFor(env, role);
  if (req.method === 'GET') return json({ publicKey: (await vapid(st)).publicKey });
  const b = await body(req), subs = (await st.get('push-subs', { type: 'json' })) || [];
  if (b.sub && /^https:\/\//.test(b.sub.endpoint || '') && b.sub.keys) {
    const s = { endpoint: clip(b.sub.endpoint, 1000), keys: { p256dh: clip(b.sub.keys.p256dh, 200), auth: clip(b.sub.keys.auth, 100) }, at: Date.now() };
    await st.setJSON('push-subs', [...subs.filter(x => x.endpoint !== s.endpoint), s].slice(-6));
    return json({ ok: true });
  }
  if (b.off) { await st.setJSON('push-subs', subs.filter(x => x.endpoint !== b.off)); return json({ ok: true }); }
  if (b.test) return json(await sendPush(st, { title: 'Ladder alerts are on', body: 'This is where your good days will show up.', url: page(role), tag: 'ladder-test' }, env, fetchImpl));
  return bad('Nothing to do');
}

// What to send this morning. Pure, so it can be tested: returns the messages and the updated memory of what was sent.
// Never more alerts for a hobby than its number per week or month, plus one note if a day already announced or planned turns bad.
export function dueAlerts(X, mem) {
  const G = Engine(X), sent = { ...(mem.sent || {}) }, out = [];
  for (const k of Object.keys(sent)) if (sent[k].d < addDays(X.TD, -400)) delete sent[k];
  for (const w of G.gds()) {
    const n = X.S.p.flatMap(s => s.goals).flatMap(function all(g) { return [g, ...(g.kids || []).flatMap(all)]; }).find(x => x.id === w.t);
    const P = G.picks(w), soon = addDays(X.TD, Math.max(w.lead, 2));
    const watch = new Set([...Object.values(sent).filter(x => x.w === w.id && !x.off).map(x => x.d), ...(n.cal || [])]);
    for (const d of watch) {
      const id = w.id + '|' + d;
      if (d < X.TD || d > soon || (sent[id] && sent[id].off)) continue;
      const r = G.rate(w, d);
      if (r.nowx || r.s >= 60 || (r.none && d === X.TD)) continue;
      const next = P.find(x => x.k !== d);
      sent[id] = { w: w.id, d, off: true };
      out.push({ title: `${G.wname(w)}: ${G.dayw(d)} is off`, body: (r.none ? 'Something else is on your calendar then.' : 'The forecast changed: ' + G.why(w, r) + '.') + (next ? ` Next best is ${G.dayw(next.k)}, ${G.span(next.r.a, next.r.b)}.` : ' No other good day in the forecast yet.'), tag: 'ladder-' + id });
    }
    for (const x of P) {
      const id = w.id + '|' + x.k;
      if (sent[id] || G.sendDay(x) > X.TD) continue;
      const used = new Set([...Object.values(sent).filter(s => s.w === w.id && !s.off && G.pstart(n.per, s.d) === x.p).map(s => s.d), ...(n.logs || []).filter(d => G.pstart(n.per, d) === x.p)]);
      if (used.size >= n.goal) continue;
      const [title, text] = G.alertTxt(x);
      sent[id] = { w: w.id, d: x.k };
      out.push({ title, body: text, tag: 'ladder-' + id });
    }
  }
  return { out, mem: { ...mem, sent } };
}
// Runs with the 15-minute cron; does its work once a day, at the hour picked in Ladder.
export async function ladderAlerts(env, { now = Date.now(), fetchImpl = (...a) => fetch(...a) } = {}) {
  const st = store(env); let total = 0;
  for (const role of ['jax', 'partner']) {
    const subs = await st.get('subs/' + role, { type: 'json' });
    if (!subs || !subs.length) continue;
    const doc = await st.get('kv/ladder4' + (role === 'partner' ? '-partner' : ''), { type: 'json' });
    let S = null; try { S = JSON.parse(doc.v); } catch {}
    if (!S || !S.gs || !Array.isArray(S.gd) || !Array.isArray(S.p)) continue;
    const loc = cleanLoc(S.gs.loc) || Engine({ S: {} }).HOME, t = localNow(now, loc[3]), at = +S.gs.at || 9;
    if (t.hour < at || t.hour > at + 3) continue;
    const mk = 'alerts/' + role, m = await st.getWithMetadata(mk, { type: 'json' }), mem = (m && m.data) || {};
    if (mem.day === t.date) continue;
    let WX; try { WX = await forecast(env, loc, { now, fetchImpl }); } catch { continue; } // try again in 15 minutes
    const X = { S: { ...S, my: S.my || [] }, TD: t.date, HR: t.hour, WX, other: role !== 'jax', JOBS: jobList(await scheduleReader(env.DB)(), t.date, role) };
    const r = dueAlerts(X, mem);
    // Saved before sending: a repeat run must never send the same alerts twice.
    if (!(await st.setJSON(mk, { ...r.mem, day: t.date }, m ? { onlyIfMatch: m.etag } : { onlyIfNew: true })).modified) continue;
    for (const p of r.out.slice(0, 6)) total += (await sendPush(subsFor(env, role), { ...p, url: page(role) }, env, fetchImpl)).sent || 0;
  }
  return total;
}

export const ladderRoutes = {
  'ladder-link': (req, env) => linkHandler(req, env),
  'ladder-invite': (req, env) => inviteHandler(req, env),
  'ladder-data': (req, env) => dataHandler(req, env),
  'ladder-jobs': (req, env) => jobsHandler(req, env),
  'ladder-weather': (req, env) => weatherHandler(req, env),
  'ladder-geo': (req, env) => geoHandler(req, env),
  'ladder-push': (req, env) => pushHandler(req, env),
};
