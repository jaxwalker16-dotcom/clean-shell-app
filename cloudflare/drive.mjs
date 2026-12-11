// Google Drive sign-in kept on the server, so the app stays connected instead of signing in again every hour.
// The client secret and the long-lived refresh token never reach the phone; the app asks /api/drive-token
// for a short access token and uploads straight to Drive with it.
// Cloudflare variables: GOOGLE_CLIENT_ID (text), GOOGLE_CLIENT_SECRET (secret). Store: blobStore(db, 'drive').
import crypto from 'node:crypto';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const STATE_TTL = 10 * 60 * 1000;

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const authed = (req, env) => env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const configured = env => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const redirectUri = req => new URL(req.url).origin + '/auth/google/callback';
const back = (req, q) => Response.redirect(new URL(req.url).origin + '/?' + new URLSearchParams(q) + '#/settings', 302);

async function tokenCall(fetchImpl, params) {
  const r = await fetchImpl(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, ...j };
}

// POST /api/drive-start (app key) → { url } to send the browser to Google's sign-in page.
export async function startHandler(req, { store, env }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  if (!configured(env)) return json({ error: 'Google sign-in isn\'t set up on the server yet', notConfigured: true }, 503);
  const body = await req.json().catch(() => ({}));
  const state = crypto.randomBytes(24).toString('hex');
  await store.setJSON('state/' + state, { at: Date.now() });
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID,
    redirect_uri: redirectUri(req),
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent', // always hand back a refresh token, even on a reconnect
    include_granted_scopes: 'true',
    state,
  });
  if (body.email) p.set('login_hint', String(body.email).slice(0, 200));
  return json({ url: AUTH_URL + '?' + p });
}

// GET /auth/google/callback?code&state — Google sends the browser here after sign-in.
export async function callbackHandler(req, { store, env, fetchImpl = fetch }) {
  const q = new URL(req.url).searchParams;
  if (q.get('error')) return back(req, { drive: 'error', why: q.get('error') === 'access_denied' ? 'You cancelled the Google sign-in' : 'Google said: ' + q.get('error') });
  const state = q.get('state') || '';
  const saved = /^[a-f0-9]{48}$/.test(state) ? await store.get('state/' + state, { type: 'json' }) : null;
  if (saved) await store.delete('state/' + state);
  if (!saved || Date.now() - saved.at > STATE_TTL) return back(req, { drive: 'error', why: 'That sign-in link expired. Tap Connect again.' });
  if (!configured(env)) return back(req, { drive: 'error', why: 'Google sign-in isn\'t set up on the server yet' });
  const t = await tokenCall(fetchImpl, { code: q.get('code') || '', client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri(req), grant_type: 'authorization_code' });
  if (!t.ok || !t.refresh_token) return back(req, { drive: 'error', why: 'Google didn\'t finish the sign-in (' + (t.error_description || t.error || 'no refresh token') + ')' });
  if (t.scope && !t.scope.split(' ').includes(SCOPE)) return back(req, { drive: 'error', why: 'Drive access wasn\'t allowed. Tap Connect and tick the Drive box.' });
  await store.setJSON('google', { refresh: t.refresh_token, access: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000, at: Date.now() });
  return back(req, { drive: 'connected' });
}

// POST /api/drive-token (app key) → { connected, access_token, expires_at }
export async function tokenHandler(req, { store, env, fetchImpl = fetch }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const g = await store.get('google', { type: 'json' });
  if (!g || !g.refresh) return json({ connected: false, configured: configured(env) });
  if (g.access && g.exp > Date.now() + 2 * 60 * 1000) return json({ connected: true, access_token: g.access, expires_at: g.exp });
  if (!configured(env)) return json({ error: 'Google sign-in isn\'t set up on the server yet' }, 503);
  const t = await tokenCall(fetchImpl, { refresh_token: g.refresh, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, grant_type: 'refresh_token' });
  if (!t.ok) {
    if (t.error === 'invalid_grant') { await store.delete('google'); return json({ connected: false, expired: true, configured: true }); }
    return json({ error: 'Google didn\'t give a new sign-in (' + (t.error || t.status) + ')' }, 502);
  }
  const rec = { ...g, access: t.access_token, exp: Date.now() + (t.expires_in || 3600) * 1000 };
  if (t.refresh_token) rec.refresh = t.refresh_token;
  await store.setJSON('google', rec);
  return json({ connected: true, access_token: rec.access, expires_at: rec.exp });
}

// POST /api/drive-disconnect (app key) — signs the CRM out of Google. Files already in Drive stay there.
export async function disconnectHandler(req, { store, env, fetchImpl = fetch }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const g = await store.get('google', { type: 'json' });
  if (g && g.refresh) await fetchImpl(REVOKE_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'token=' + encodeURIComponent(g.refresh) }).catch(() => {});
  await store.delete('google');
  return json({ ok: true });
}
