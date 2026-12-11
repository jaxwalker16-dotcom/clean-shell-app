// Server-side Google Drive sign-in (cloudflare/drive.mjs). Run: node --test tests/drive.test.mjs
import assert from 'node:assert/strict';
import { startHandler, callbackHandler, tokenHandler, disconnectHandler } from '../cloudflare/drive.mjs';

function memStore() {
  const m = new Map();
  return {
    m,
    async get(k, o = {}) { const x = m.get(k); if (x == null) return null; return o.type === 'json' ? JSON.parse(x) : x; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); return { modified: true }; },
    async delete(k) { m.delete(k); },
  };
}
const env = { APP_KEY: 'k', GOOGLE_CLIENT_ID: 'cid.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'sec' };
const ORIGIN = 'https://cleanshellcrm.example.workers.dev';
const post = (path, body, key = 'k') => new Request(ORIGIN + path, { method: 'POST', headers: { 'x-app-key': key, 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
const fakeGoogle = (reply, calls = []) => async (url, opts) => { calls.push({ url, body: String(opts && opts.body || '') }); const [status, j] = reply(url, String(opts && opts.body || '')); return new Response(JSON.stringify(j), { status }); };

// start: needs the app key and the server config
{
  const store = memStore();
  assert.equal((await startHandler(post('/api/drive-start', {}, 'wrong'), { store, env })).status, 401);
  const nc = await startHandler(post('/api/drive-start'), { store, env: { APP_KEY: 'k' } });
  assert.equal(nc.status, 503); assert.equal((await nc.json()).notConfigured, true);
  const r = await startHandler(post('/api/drive-start', { email: 'jax@example.com' }), { store, env });
  const url = new URL((await r.json()).url);
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(url.searchParams.get('redirect_uri'), ORIGIN + '/auth/google/callback');
  assert.equal(url.searchParams.get('scope'), 'https://www.googleapis.com/auth/drive.file');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('login_hint'), 'jax@example.com');
  assert.ok(store.m.has('state/' + url.searchParams.get('state')));
}

// callback: bad state is refused, good state stores the refresh token once
{
  const store = memStore();
  const bad = await callbackHandler(new Request(ORIGIN + '/auth/google/callback?code=c&state=' + 'a'.repeat(48)), { store, env, fetchImpl: () => { throw new Error('no call'); } });
  assert.equal(bad.status, 302); assert.match(bad.headers.get('location'), /drive=error/);

  const start = await startHandler(post('/api/drive-start'), { store, env });
  const state = new URL((await start.json()).url).searchParams.get('state');
  const calls = [];
  const ok = await callbackHandler(new Request(ORIGIN + '/auth/google/callback?code=abc&state=' + state), { store, env,
    fetchImpl: fakeGoogle(() => [200, { access_token: 'at1', refresh_token: 'rt1', expires_in: 3600, scope: 'https://www.googleapis.com/auth/drive.file' }], calls) });
  assert.equal(ok.headers.get('location'), ORIGIN + '/?drive=connected#/settings');
  const b = new URLSearchParams(calls[0].body);
  assert.equal(b.get('code'), 'abc'); assert.equal(b.get('client_secret'), 'sec'); assert.equal(b.get('redirect_uri'), ORIGIN + '/auth/google/callback');
  assert.equal((await store.get('google', { type: 'json' })).refresh, 'rt1');
  assert.ok(!store.m.has('state/' + state), 'state is single use');

  const cancelled = await callbackHandler(new Request(ORIGIN + '/auth/google/callback?error=access_denied'), { store, env });
  assert.match(decodeURIComponent(cancelled.headers.get('location')), /cancelled/);
}

// token: cached, refreshed, and cleared when Google revokes it
{
  const store = memStore();
  assert.deepEqual(await (await tokenHandler(post('/api/drive-token'), { store, env })).json(), { connected: false, configured: true });

  await store.setJSON('google', { refresh: 'rt1', access: 'at1', exp: Date.now() + 30 * 60 * 1000 });
  const cached = await (await tokenHandler(post('/api/drive-token'), { store, env, fetchImpl: () => { throw new Error('should use cache'); } })).json();
  assert.equal(cached.access_token, 'at1');

  await store.setJSON('google', { refresh: 'rt1', access: 'old', exp: Date.now() - 1 });
  const calls = [];
  const fresh = await (await tokenHandler(post('/api/drive-token'), { store, env, fetchImpl: fakeGoogle(() => [200, { access_token: 'at2', expires_in: 3599 }], calls) })).json();
  assert.equal(fresh.access_token, 'at2'); assert.equal(new URLSearchParams(calls[0].body).get('grant_type'), 'refresh_token');
  assert.equal((await store.get('google', { type: 'json' })).refresh, 'rt1');

  await store.setJSON('google', { refresh: 'rt1', access: 'old', exp: 0 });
  const gone = await (await tokenHandler(post('/api/drive-token'), { store, env, fetchImpl: fakeGoogle(() => [400, { error: 'invalid_grant' }]) })).json();
  assert.equal(gone.connected, false); assert.equal(gone.expired, true);
  assert.equal(await store.get('google'), null);
  assert.equal((await tokenHandler(post('/api/drive-token', {}, ''), { store, env })).status, 401);
}

// disconnect: revokes at Google and forgets the sign-in
{
  const store = memStore(); const calls = [];
  await store.setJSON('google', { refresh: 'rt9' });
  assert.equal((await disconnectHandler(post('/api/drive-disconnect'), { store, env, fetchImpl: fakeGoogle(() => [200, {}], calls) })).status, 200);
  assert.match(calls[0].url, /revoke/); assert.equal(calls[0].body, 'token=rt9');
  assert.equal(await store.get('google'), null);
}
console.log('drive tests passed');
