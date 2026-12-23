// Customer portal, online booking and automatic follow-ups. Framework-free so it can be tested.
import crypto from 'node:crypto';
import { digits, e164 } from './_sms.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const authed = (req, env) => env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const okToken = t => /^[A-Za-z0-9_-]{16,64}$/.test(String(t || ''));
const clip = (s, n) => String(s ?? '').slice(0, n);

async function pushInbox(store, ev) {
  const inbox = (await store.get('inbox', { type: 'json' })) || [];
  inbox.push({ id: crypto.randomUUID(), at: Date.now(), ...ev });
  await store.setJSON('inbox', inbox.slice(-300));
}

// ---- app → server (needs APP_KEY) ----
export async function publishHandler(req, { store, env }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: 'Bad JSON' }, 400);
  if (body.booking) { await store.setJSON('booking', body.booking); return json({ ok: true }); }
  if (!okToken(body.token) || !body.doc) return json({ error: 'Missing token or doc' }, 400);
  const s = JSON.stringify(body.doc); if (s.length > 400000) return json({ error: 'Too big' }, 413);
  await store.setJSON('portal/' + body.token, { ...body.doc, publishedAt: Date.now() });
  return json({ ok: true });
}
export async function imageHandler(req, { store, env }) {
  const url = new URL(req.url);
  if (req.method === 'POST') {
    if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
    const t = url.searchParams.get('t'), id = url.searchParams.get('id');
    if (!okToken(t) || !/^[A-Za-z0-9_-]{1,64}$/.test(id || '')) return json({ error: 'Bad id' }, 400);
    const type = req.headers.get('content-type') || 'image/jpeg';
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: 'Images only' }, 415);
    const buf = await req.arrayBuffer(); if (buf.byteLength > 6e6) return json({ error: 'Image too big' }, 413);
    await store.set('img/' + t + '/' + id, buf, { metadata: { type } });
    return json({ ok: true, url: `/api/portal-image?t=${t}&id=${id}` });
  }
  const t = url.searchParams.get('t'), id = url.searchParams.get('id');
  if (!okToken(t) || !/^[A-Za-z0-9_-]{1,64}$/.test(id || '')) return new Response('Not found', { status: 404 });
  const r = await store.getWithMetadata('img/' + t + '/' + id, { type: 'arrayBuffer' });
  if (!r || !r.data) return new Response('Not found', { status: 404 });
  return new Response(r.data, { headers: { 'content-type': (r.metadata && r.metadata.type) || 'image/jpeg', 'cache-control': 'private, max-age=3600' } });
}
export async function inboxHandler(req, { store, env }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const inbox = (await store.get('inbox', { type: 'json' })) || [];
  if (req.method === 'POST') { // acknowledge: drop handled events
    const { ids = [] } = await req.json().catch(() => ({}));
    await store.setJSON('inbox', inbox.filter(e => !ids.includes(e.id)));
    return json({ ok: true });
  }
  return json({ events: inbox });
}

// ---- customer → server (public, token-guarded) ----
export async function viewHandler(req, { store }) {
  const t = new URL(req.url).searchParams.get('t');
  if (!okToken(t)) return json({ error: 'Not found' }, 404);
  const doc = await store.get('portal/' + t, { type: 'json' });
  return doc ? json(doc) : json({ error: 'Not found' }, 404);
}
export async function actionHandler(req, { store }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const b = await req.json().catch(() => null);
  if (!b || !okToken(b.t)) return json({ error: 'Not found' }, 404);
  const doc = await store.get('portal/' + b.t, { type: 'json' });
  if (!doc) return json({ error: 'Not found' }, 404);
  const job = (doc.jobs || []).find(j => j.id === b.jobId);
  if (b.kind === 'approve') {
    if (!job || !job.quote) return json({ error: 'Quote not found' }, 404);
    const sig = String(b.signature || '');
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length > 300000) return json({ error: 'Please sign to approve' }, 400);
    const opt = Math.max(0, Math.min((job.quote.options || []).length - 1, +b.option || 0));
    job.quote.approved = { at: Date.now(), option: opt, name: clip(b.name, 80) };
    await store.setJSON('portal/' + b.t, doc);
    await pushInbox(store, { type: 'approve', token: b.t, jobId: job.id, option: opt, name: clip(b.name, 80), signature: sig });
    return json({ ok: true });
  }
  if (b.kind === 'message') {
    const text = clip(b.text, 1000).trim(); if (!text) return json({ error: 'Empty' }, 400);
    await pushInbox(store, { type: 'message', token: b.t, jobId: job && job.id, text });
    return json({ ok: true });
  }
  return json({ error: 'Unknown action' }, 400);
}
export async function bookingHandler(req, { store }) {
  if (req.method === 'GET') { const cfg = await store.get('booking', { type: 'json' }); return cfg ? json(cfg) : json({ error: 'Booking is not set up yet' }, 404); }
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: 'Bad JSON' }, 400);
  if (b.website) return json({ ok: true }); // honeypot: bots fill hidden fields
  const name = clip(b.name, 80).trim(), phone = e164(b.phone);
  if (!name || !phone) return json({ error: 'Please add your name and a US phone number' }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) return json({ error: 'Pick a day' }, 400);
  const recent = ((await store.get('inbox', { type: 'json' })) || []).filter(e => e.type === 'booking' && e.phone === phone && Date.now() - e.at < 600000);
  if (recent.length >= 3) return json({ error: 'Request already received. We\'ll be in touch soon.' }, 429);
  await pushInbox(store, { type: 'booking', name, phone, email: clip(b.email, 120), service: clip(b.service, 120), size: clip(b.size, 10), vehicle: clip(b.vehicle, 120), address: clip(b.address, 200), city: clip(b.city, 80), date: b.date, time: clip(b.time, 10), referredBy: clip(b.referredBy, 80).trim(), notes: clip(b.notes, 1000) });
  return json({ ok: true });
}

// ---- automatic follow-ups ----
export async function followupsSyncHandler(req, { store, env }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const { items = [] } = await req.json().catch(() => ({}));
  const sent = (await store.get('fu-sent', { type: 'json' })) || {};
  const queue = items.filter(i => i && i.id && e164(i.to) && i.body && +i.at > 0 && !sent[i.id]).slice(0, 500)
    .map(i => ({ id: clip(i.id, 120), to: e164(i.to), body: clip(i.body, 1600), at: +i.at, jobId: clip(i.jobId, 64), k: clip(i.k, 30) }));
  await store.setJSON('fu-queue', queue);
  return json({ ok: true, queued: queue.length, sent: Object.keys(sent) });
}
export async function followupsRun({ store, env, now = Date.now(), send }) {
  const queue = (await store.get('fu-queue', { type: 'json' })) || [];
  const sent = (await store.get('fu-sent', { type: 'json' })) || {};
  const due = queue.filter(i => i.at <= now && !sent[i.id] && now - i.at < 2 * 86400000); // skip anything >2 days stale
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: env.TZ_NAME || 'America/New_York' }).format(new Date(now)));
  if (hour < 8 || hour >= 20) return { sent: 0, quiet: true }; // quiet hours
  let n = 0;
  for (const i of due.slice(0, 20)) {
    try { await send(i.to, i.body); sent[i.id] = now; n++; await pushInbox(store, { type: 'followup-sent', id: i.id, jobId: i.jobId, k: i.k }); }
    catch (e) { await pushInbox(store, { type: 'followup-failed', id: i.id, jobId: i.jobId, k: i.k, error: clip(e.message, 200) }); sent[i.id] = now; }
  }
  await store.setJSON('fu-sent', sent);
  await store.setJSON('fu-queue', queue.filter(i => !sent[i.id]));
  return { sent: n };
}

// ---- website quote form (cleanshelldetailing.com → Requests) ----
const QUOTE_ORIGINS = /^https:\/\/(www\.)?cleanshelldetailing\.com$|^https:\/\/[a-z0-9-]+\.squarespace\.com$/;
const cors = (req) => { const o = req.headers.get('origin') || ''; return QUOTE_ORIGINS.test(o) ? { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin' } : {}; };
const cjson = (req, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req) } });
export async function quoteHandler(req, { store }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return cjson(req, { error: 'POST only' }, 405);
  const fd = await req.formData().catch(() => null);
  if (!fd) return cjson(req, { error: 'Something went wrong. Please text us instead.' }, 400);
  const g = k => String(fd.get(k) || '');
  if (g('website')) return cjson(req, { ok: true }); // honeypot
  const name = clip(g('name'), 80).trim(), phone = e164(g('phone'));
  if (!name || !phone) return cjson(req, { error: 'Please add your name and a US phone number.' }, 400);
  const inbox = (await store.get('inbox', { type: 'json' })) || [];
  if (inbox.filter(e => e.type === 'quote' && e.phone === phone && Date.now() - e.at < 600000).length >= 3) return cjson(req, { error: 'Got it already. We\'ll text you soon.' }, 429);
  const id = crypto.randomUUID(), photos = [];
  for (const f of fd.getAll('photos').slice(0, 4)) {
    if (!f || typeof f.arrayBuffer !== 'function' || !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 3e6) continue;
    const key = id + '-' + photos.length;
    await store.set('quote-img/' + key, await f.arrayBuffer(), { metadata: { type: f.type } });
    photos.push('/api/quote-photo?id=' + key);
  }
  // Keep every other field the form sent, so nothing the customer typed is lost if the website form changes.
  const KNOWN = new Set(['name', 'phone', 'email', 'town', 'vehicle', 'service', 'extra', 'days', 'notes', 'photos', 'website']), fields = [];
  for (const [k, val] of fd.entries()) {
    if (KNOWN.has(k) || typeof val !== 'string' || !val.trim() || fields.length >= 40) continue;
    const prev = fields.find(f => f.k === k);
    if (prev) prev.v = clip(prev.v + ', ' + val.trim(), 2000); else fields.push({ k: clip(k, 60), v: clip(val.trim(), 2000) });
  }
  const services = fd.getAll('service').map(x => clip(String(x), 80).trim()).filter(Boolean);
  const sentPhotos = fd.getAll('photos').filter(f => f && typeof f.arrayBuffer === 'function' && f.size > 0).length;
  await pushInbox(store, { type: 'quote', name, phone, phoneTyped: clip(g('phone'), 40), email: clip(g('email'), 120), town: clip(g('town'), 80), vehicle: clip(g('vehicle'), 120), service: services.join(', '),
    extraDirt: g('extra') === 'yes', extraRaw: clip(g('extra'), 80), days: fd.getAll('days').map(d => clip(d, 12)).slice(0, 7), notes: clip(g('notes'), 5000), photos,
    photosSkipped: Math.max(0, sentPhotos - photos.length), fields, page: clip(req.headers.get('referer') || '', 300) });
  return cjson(req, { ok: true });
}
export async function quotePhotoHandler(req, { store }) {
  const id = new URL(req.url).searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}-\d$/.test(id)) return new Response('Not found', { status: 404 });
  const r = await store.getWithMetadata('quote-img/' + id, { type: 'arrayBuffer' });
  if (!r || !r.data) return new Response('Not found', { status: 404 });
  return new Response(r.data, { headers: { 'content-type': (r.metadata && r.metadata.type) || 'image/jpeg', 'cache-control': 'private, max-age=86400' } });
}
