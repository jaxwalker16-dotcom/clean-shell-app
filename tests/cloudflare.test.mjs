// Cloudflare storage + the move from Netlify. Uses Node's built-in SQLite as a stand-in for D1.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { blobStore, syncHandlerD1, CHUNK } from '../cloudflare/d1.mjs';
import { migrateHandler, STEPS } from '../cloudflare/migrate.mjs';
import { syncHandler } from '../netlify/functions/_sync.mjs';
import { quoteHandler, quotePhotoHandler, inboxHandler } from '../netlify/functions/_portal.mjs';
import { leadsHandler, ingestHandler, sendPush } from '../netlify/functions/_leads.mjs';
import { threadsHandler } from '../netlify/functions/_sms.mjs';

function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    async first() { return sql.prepare(q).get(...args) ?? null; },
    async all() { return { results: sql.prepare(q).all(...args) }; },
    async run() { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
    _run() { if (/^\s*(SELECT)/i.test(q)) return { results: sql.prepare(q).all(...args) }; const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return {
    prepare: q => stmt(q),
    async batch(list) { sql.exec('BEGIN'); try { const out = list.map(s => s._run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } },
  };
}
// In-memory Netlify Blobs store, for the "old site"
function memStore() {
  const m = new Map(); let v = 0;
  return {
    async get(k, o = {}) { const x = m.get(k); if (!x) return null; return o.type === 'json' ? JSON.parse(x.d) : o.type === 'arrayBuffer' ? x.d : x.d; },
    async getWithMetadata(k, o = {}) { const x = m.get(k); if (!x) return null; return { data: o.type === 'json' ? JSON.parse(x.d) : x.d, etag: x.e, metadata: x.meta || {} }; },
    async set(k, val, o = {}) { m.set(k, { d: val, e: 'e' + (++v), meta: o.metadata }); return { modified: true }; },
    async setJSON(k, val, o = {}) { const x = m.get(k); if (o.onlyIfMatch && (!x || x.e !== o.onlyIfMatch)) return { modified: false }; if (o.onlyIfNew && x) return { modified: false }; m.set(k, { d: JSON.stringify(val), e: 'e' + (++v) }); return { modified: true }; },
  };
}

// ---- blob store ----
{
  const db = fakeD1(), s = blobStore(db, 'portal'), other = blobStore(db, 'leads');
  assert.equal(await s.get('nope', { type: 'json' }), null);
  assert.deepEqual(await s.setJSON('a', { x: 1 }, { onlyIfNew: true }).then(r => r.modified), true);
  assert.equal((await s.setJSON('a', { x: 2 }, { onlyIfNew: true })).modified, false);
  assert.deepEqual(await s.get('a', { type: 'json' }), { x: 1 });
  assert.equal(await other.get('a'), null, 'stores are separate');
  const w = await s.getWithMetadata('a', { type: 'json' });
  assert.equal((await s.setJSON('a', { x: 3 }, { onlyIfMatch: 'stale' })).modified, false);
  assert.equal((await s.setJSON('a', { x: 3 }, { onlyIfMatch: w.etag })).modified, true);
  assert.deepEqual(await s.get('a', { type: 'json' }), { x: 3 });
  // big values are split and come back whole; binary keeps its metadata
  const big = { t: 'é🚗'.repeat(CHUNK) };
  await s.setJSON('big', big);
  assert.ok((await s.get('big', { type: 'json' })).t === big.t, 'big value with emoji comes back whole');
  await s.setJSON('big', { t: 'small' });
  assert.deepEqual(await s.get('big', { type: 'json' }), { t: 'small' });
  const bytes = new Uint8Array(1_500_000).map((_, i) => i % 251);
  await s.set('img/1', bytes.buffer, { metadata: { type: 'image/png' } });
  const g = await s.getWithMetadata('img/1', { type: 'arrayBuffer' });
  assert.equal(g.metadata.type, 'image/png'); assert.deepEqual(new Uint8Array(g.data), bytes);
  assert.deepEqual(await s.keys('img/'), ['img/1']);
}

// ---- sync on D1 behaves like the Netlify one ----
{
  const db = fakeD1(), env = { APP_KEY: 'k' }; let clock = 1000;
  const call = (method, q = '', body) => syncHandlerD1(new Request('https://x/api/sync' + q, { method, headers: { 'x-app-key': 'k' }, body: body && JSON.stringify(body) }), { db, env, now: () => clock }).then(async r => ({ status: r.status, j: await r.json() }));
  assert.equal((await syncHandlerD1(new Request('https://x/api/sync'), { db, env })).status, 401);
  assert.equal((await call('GET', '?count=1')).j.count, 0);
  clock = 2000; assert.equal((await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: { id: 'a', name: 'Ann' }, at: 10 }, { s: 'jobs', id: 'j', rec: { id: 'j' }, at: 10 }, { s: 'bad', id: 'x', rec: {}, at: 1 }] })).j.applied, 2);
  assert.equal((await call('GET', '?count=1')).j.count, 2);
  clock = 3000; await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: { id: 'a', name: 'Old' }, at: 5 }] });
  let g = await call('GET', '?since=0'); assert.equal(g.j.changes.find(c => c.id === 'a').rec.name, 'Ann');
  clock = 4000; await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: null, at: 20 }] });
  g = await call('GET', '?since=2500'); assert.deepEqual(g.j.changes, [{ s: 'customers', id: 'a', rec: null, at: 20 }]);
  assert.equal((await call('GET', '?count=1')).j.count, 1);
}

// ---- push is sent with fetch ----
{
  const store = memStore(), env = { APP_KEY: 'k' };
  const { publicKey } = await (await leadsHandler(new Request('https://x/api/leads?vapid=1', { headers: { 'x-app-key': 'k' } }), { store, env })).json();
  // a real-looking subscription: the browser's key is just another P-256 key
  const { generateVAPIDKeys } = await import('web-push');
  const sub = { endpoint: 'https://push.example/abc', keys: { p256dh: generateVAPIDKeys().publicKey, auth: 'AAAAAAAAAAAAAAAAAAAAAA' } };
  await store.setJSON('push-subs', [sub, { ...sub, endpoint: 'https://push.example/gone' }]);
  const sent = [];
  const r = await sendPush(store, { title: 't' }, env, async (url, o) => { sent.push({ url, o }); return new Response('', { status: url.endsWith('gone') ? 410 : 201 }); });
  assert.deepEqual(r, { sent: 1, removed: 1 });
  assert.match(sent[0].o.headers.Authorization, /^vapid t=.*k=/); assert.equal(sent[0].o.headers['Content-Encoding'], 'aes128gcm');
  assert.ok(publicKey.length > 80);
}

// ---- the move: pull everything from a fake old Netlify site ----
{
  const K = 'k', oldEnv = { APP_KEY: K };
  const old = { sync: memStore(), leads: memStore(), portal: memStore(), sms: memStore() };
  const H = (h, store, req) => h(req, { store, env: oldEnv });
  // fill the old site the way the app would
  await syncHandler(new Request('https://old/api/sync', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ changes: [
    { s: 'customers', id: 'c1', rec: { id: 'c1', name: 'Ann' }, at: 100 },
    { s: 'jobs', id: 'j1', rec: { id: 'j1', total: 150 }, at: 100 },
    { s: 'customers', id: 'gone', rec: null, at: 90 },
    { s: 'kv', id: 'settings', rec: { bizName: 'Clean Shell' }, at: 50 },
  ] }) }), { store: old.sync, env: oldEnv });
  const fd = new FormData(); fd.set('name', 'Bob'); fd.set('phone', '4045551234'); fd.append('photos', new File([new Uint8Array([255, 216, 1, 2, 3])], 'a.jpg', { type: 'image/jpeg' }));
  await quoteHandler(new Request('https://old/api/quote', { method: 'POST', body: fd }), { store: old.portal });
  const ev = (await old.portal.get('inbox', { type: 'json' }))[0];
  // the app already moved that request into its saved list (kv 'requests') and acknowledged it
  await syncHandler(new Request('https://old/api/sync', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ changes: [{ s: 'kv', id: 'requests', rec: { v: [ev] }, at: 60 }] }) }), { store: old.sync, env: oldEnv });
  await H(inboxHandler, old.portal, new Request('https://old/api/portal-inbox', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ ids: [ev.id] }) }));
  await ingestHandler(new Request('https://old/api/leads-ingest', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ posts: [{ source: 'nextdoor', text: 'Need a car detailer in Canton', url: 'https://nextdoor.com/p/9' }] }) }), { store: old.leads, env: oldEnv });
  await old.sms.setJSON('t/4045551234', { phone: '+14045551234', messages: [{ dir: 'in', body: 'hi', at: 5, sid: 'S1' }] });
  await old.sms.setJSON('index', { 4045551234: { phone: '+14045551234', lastAt: 5 } });

  const oldFetch = async (url, o = {}) => {
    const u = new URL(url), req = new Request(url, o), p = u.pathname;
    if (u.origin !== 'https://cleanshellcrm.netlify.app') throw new Error('wrong host');
    if (p === '/api/sync') return syncHandler(req, { store: old.sync, env: oldEnv });
    if (p === '/api/leads') return H(leadsHandler, old.leads, req);
    if (p === '/api/portal-inbox') return H(inboxHandler, old.portal, req);
    if (p === '/api/quote-photo') return quotePhotoHandler(req, { store: old.portal });
    if (p === '/api/sms-threads') return H(threadsHandler, old.sms, req);
    return new Response('Not found', { status: 404 });
  };

  const db = fakeD1(), env = { APP_KEY: K }, stores = { leads: blobStore(db, 'leads'), portal: blobStore(db, 'portal'), sms: blobStore(db, 'sms') };
  let clock = 5000;
  // the new install already pushed blank settings before the move
  await syncHandlerD1(new Request('https://new/api/sync', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ changes: [{ s: 'kv', id: 'settings', rec: { bizName: '' }, at: 4000 }] }) }), { db, env, now: () => clock });
  const step = async (s, cursor = 0, from = 'https://cleanshellcrm.netlify.app/') => (await migrateHandler(new Request('https://new/api/migrate', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ from, step: s, cursor }) }), { db, stores, env, fetchImpl: oldFetch, now: () => clock })).json();
  assert.equal((await migrateHandler(new Request('https://new/api/migrate', { method: 'POST', body: '{}' }), { db, stores, env })).status, 401);
  assert.match((await step('sync', 0, 'http://nope')).error, /https/);
  for (let round = 0; round < 2; round++) { // twice: running it again is harmless
    for (const s of STEPS) { let r, c = 0; do { r = await step(s, c); assert.ok(r.ok, s + ': ' + r.error); c = r.cursor; } while (!r.done); }
  }
  const all = await (await syncHandlerD1(new Request('https://new/api/sync?since=0', { headers: { 'x-app-key': K } }), { db, env, now: () => clock })).json();
  const by = Object.fromEntries(all.changes.map(c => [c.s + '/' + c.id, c]));
  assert.equal(by['customers/c1'].rec.name, 'Ann'); assert.equal(by['jobs/j1'].rec.total, 150); assert.equal(by['customers/gone'].rec, null);
  assert.equal(by['kv/settings'].rec.bizName, 'Clean Shell', 'old settings replace the blank new ones');
  assert.ok(by['kv/settings'].at >= 5000, 'and are dated now so every device takes them');
  const photo = await quotePhotoHandler(new Request('https://new' + ev.photos[0]), { store: stores.portal });
  assert.equal(photo.status, 200); assert.deepEqual([...new Uint8Array(await photo.arrayBuffer())], [255, 216, 1, 2, 3]);
  const leads = await (await leadsHandler(new Request('https://new/api/leads', { headers: { 'x-app-key': K } }), { store: stores.leads, env })).json();
  assert.equal(leads.items.length, 1);
  const th = await (await threadsHandler(new Request('https://new/api/sms-threads?phone=4045551234', { headers: { 'x-app-key': K } }), { store: stores.sms, env })).json();
  assert.equal(th.messages.length, 1);
  // a paused old site gives a clear message
  const paused = await (await migrateHandler(new Request('https://new/api/migrate', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ from: 'https://cleanshellcrm.netlify.app', step: 'sync' }) }), { db, stores, env, fetchImpl: async () => new Response('<html>Site not available</html>', { status: 503 }) })).json();
  assert.match(paused.error, /paused/);
}
console.log('cloudflare tests passed');
