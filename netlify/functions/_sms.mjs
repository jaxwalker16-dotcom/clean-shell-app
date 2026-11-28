// Core texting logic, kept free of Netlify specifics so it can be tested.
import crypto from 'node:crypto';

export const digits = s => String(s || '').replace(/\D/g, '').slice(-10);
export const e164 = s => { const d = digits(s); return d.length === 10 ? '+1' + d : null; };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// Twilio signs each webhook: base64(HMAC-SHA1(authToken, url + sorted key+value pairs)).
export function twilioSignature(authToken, url, params) {
  const data = url + Object.keys(params).sort().map(k => k + params[k]).join('');
  return crypto.createHmac('sha1', authToken).update(Buffer.from(data, 'utf8')).digest('base64');
}
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
function authed(req, env) { return env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY); }

async function readThread(store, d) { return (await store.get('t/' + d, { type: 'json' })) || { phone: '+1' + d, messages: [] }; }
async function addMessage(store, d, msg) {
  const t = await readThread(store, d);
  if (msg.sid && t.messages.some(m => m.sid === msg.sid)) return t; // Twilio retries
  t.messages.push(msg);
  if (t.messages.length > 500) t.messages = t.messages.slice(-500);
  await store.setJSON('t/' + d, t);
  const idx = (await store.get('index', { type: 'json' })) || {};
  idx[d] = { phone: t.phone, lastAt: msg.at, lastDir: msg.dir, last: msg.body.slice(0, 140), lastInAt: msg.dir === 'in' ? msg.at : (idx[d] && idx[d].lastInAt) || 0 };
  await store.setJSON('index', idx);
  return t;
}

export async function sendHandler(req, { store, env, fetchImpl = fetch }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  let body; try { body = await req.json(); } catch { return json({ error: 'Bad JSON' }, 400); }
  const to = e164(body.to), text = String(body.body || '').trim();
  if (!to) return json({ error: 'That phone number does not look like a US number' }, 400);
  if (!text) return json({ error: 'Message is empty' }, 400);
  if (text.length > 1600) return json({ error: 'Message is too long' }, 400);
  const form = new URLSearchParams({ To: to, Body: text });
  if (env.TWILIO_MESSAGING_SERVICE_SID) form.set('MessagingServiceSid', env.TWILIO_MESSAGING_SERVICE_SID); else form.set('From', env.TWILIO_FROM);
  const r = await fetchImpl(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
    method: 'POST',
    headers: { authorization: 'Basic ' + Buffer.from(env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN).toString('base64'), 'content-type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: out.message || 'Twilio refused the message', code: out.code }, 502);
  const msg = { dir: 'out', body: text, at: Date.now(), sid: out.sid, status: out.status || 'queued' };
  await addMessage(store, digits(to), msg);
  return json({ ok: true, message: msg });
}

export async function inboundHandler(req, { store, env }) {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const raw = await req.text();
  const params = Object.fromEntries(new URLSearchParams(raw));
  const url = env.PUBLIC_URL ? env.PUBLIC_URL.replace(/\/$/, '') + '/api/sms-inbound' : req.url;
  if (!safeEqual(req.headers.get('x-twilio-signature') || '', twilioSignature(env.TWILIO_AUTH_TOKEN, url, params))) return new Response('Bad signature', { status: 403 });
  const d = digits(params.From);
  if (d && params.Body != null) await addMessage(store, d, { dir: 'in', body: String(params.Body), at: Date.now(), sid: params.MessageSid });
  return new Response('<?xml version="1.0" encoding="UTF-8"?><Response></Response>', { headers: { 'content-type': 'text/xml' } });
}

export async function threadsHandler(req, { store, env }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const phone = new URL(req.url).searchParams.get('phone');
  if (phone) { const d = digits(phone); if (d.length !== 10) return json({ error: 'Bad phone' }, 400); return json(await readThread(store, d)); }
  return json({ threads: (await store.get('index', { type: 'json' })) || {}, number: env.TWILIO_FROM || null });
}
