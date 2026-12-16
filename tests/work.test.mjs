// Website "Recent work" gallery: publish from the CRM, read publicly, take down, and carry over in the Cloudflare move.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { workFeedHandler, workImageHandler, workPublishHandler } from '../netlify/functions/_work.mjs';
import { blobStore } from '../cloudflare/d1.mjs';
import { migrateHandler } from '../cloudflare/migrate.mjs';

function memStore() {
  const m = new Map();
  return {
    m,
    async get(k, o = {}) { const x = m.get(k); if (!x) return null; return o.type === 'json' ? JSON.parse(x.d) : x.d; },
    async getWithMetadata(k) { const x = m.get(k); return x ? { data: x.d, metadata: x.meta || {} } : null; },
    async set(k, d, o = {}) { m.set(k, { d, meta: o.metadata }); },
    async setJSON(k, v) { m.set(k, { d: JSON.stringify(v) }); },
    async delete(k) { m.delete(k); },
  };
}
const K = 'secret-key', env = { APP_KEY: K };
const img = (store, id, n, body = new Uint8Array([255, 216, n]), key = K, type = 'image/jpeg') =>
  workImageHandler(new Request(`https://crm/api/work-image?id=${id}&n=${n}`, { method: 'POST', headers: { 'x-app-key': key, 'content-type': type }, body }), { store, env });
const pub = (store, body, key = K, now) => workPublishHandler(new Request('https://crm/api/work-publish', { method: 'POST', headers: { 'x-app-key': key }, body: JSON.stringify(body) }), { store, env, now });
const feed = async store => (await workFeedHandler(new Request('https://crm/api/work'), { store })).json();

{
  const store = memStore();
  // locked to the app key
  assert.equal((await img(store, 'job1', 0, undefined, 'wrong')).status, 401);
  assert.equal((await pub(store, { post: { id: 'job1', photos: 1 } }, 'nope')).status, 401);
  // input checks
  assert.equal((await img(store, '../x', 0)).status, 400);
  assert.equal((await img(store, 'job1', 10)).status, 400);
  assert.equal((await img(store, 'job1', 0, 'x', K, 'text/html')).status, 415);
  // can't publish before the photos are up
  assert.equal((await pub(store, { post: { id: 'job1', photos: 2 } })).status, 409);
  assert.equal((await pub(store, { post: { id: 'job1', photos: 0 } })).status, 400);

  assert.equal((await img(store, 'job1', 0)).status, 200);
  assert.equal((await img(store, 'job1', 1)).status, 200);
  const r = await pub(store, { post: { id: 'job1', title: 'Premium Package on a Tahoe', text: 'Pet hair gone.\u0000', town: 'Canton', date: '2026-12-14', photos: 2 }, business: { name: 'Clean Shell Detailing', link: 'cleanshelldetailing.com/book', phone: '(205) 359-2482' } }, K, () => 1000);
  assert.equal(r.status, 200);
  await img(store, 'job2', 0);
  await pub(store, { post: { id: 'job2', title: 'Older job', date: '2026-11-01', photos: 1 } }, K, () => 2000);

  const f = await feed(store);
  assert.deepEqual(f.posts.map(p => p.id), ['job1', 'job2'], 'newest job first');
  assert.equal(f.posts[0].text, 'Pet hair gone.');
  assert.equal(f.posts[0].photos.length, 2);
  assert.match(f.posts[0].photos[0], /^\/api\/work-image\?id=job1&n=0&v=1000$/);
  assert.equal(f.business.link, 'https://cleanshelldetailing.com/book');
  const res = await workFeedHandler(new Request('https://crm/api/work'), { store });
  assert.equal(res.headers.get('access-control-allow-origin'), '*', 'any site can show the gallery');
  assert.equal((await workFeedHandler(new Request('https://crm/api/work?limit=1'), { store }).then(x => x.json())).posts.length, 1);

  // the photo is public
  const ph = await workImageHandler(new Request('https://crm' + f.posts[0].photos[1]), { store, env });
  assert.equal(ph.status, 200); assert.deepEqual([...new Uint8Array(await ph.arrayBuffer())], [255, 216, 1]);
  assert.equal((await workImageHandler(new Request('https://crm/api/work-image?id=nope&n=0'), { store, env })).status, 404);

  // republishing with fewer photos replaces the post and drops the extra photo
  await pub(store, { post: { id: 'job1', title: 'Premium Package on a Tahoe', date: '2026-12-14', photos: 1 } }, K, () => 3000);
  assert.equal((await feed(store)).posts.filter(p => p.id === 'job1').length, 1);
  assert.equal(store.m.has('work-img/job1/1'), false);

  // take it down
  assert.equal((await pub(store, { remove: 'job1' }).then(x => x.json())).removed, true);
  assert.deepEqual((await feed(store)).posts.map(p => p.id), ['job2']);
  assert.equal(store.m.has('work-img/job1/0'), false);
}

// ---- Cloudflare move brings the gallery over ----
function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    async first() { return sql.prepare(q).get(...args) ?? null; },
    async all() { return { results: sql.prepare(q).all(...args) }; },
    async run() { const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
    _run() { if (/^\s*SELECT/i.test(q)) return { results: sql.prepare(q).all(...args) }; const r = sql.prepare(q).run(...args); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: q => stmt(q), async batch(list) { sql.exec('BEGIN'); try { const out = list.map(s => s._run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
}
{
  const old = memStore();
  for (const [id, n, date] of [['a', 2, '2026-12-10'], ['b', 1, '2026-12-01'], ['c', 3, '2026-11-20']]) {
    for (let i = 0; i < n; i++) await img(old, id, i, new Uint8Array([9, i]));
    await pub(old, { post: { id, title: 'Job ' + id, date, photos: n }, business: { name: 'Clean Shell Detailing', link: 'https://x.com' } });
  }
  const oldFetch = async url => {
    const u = new URL(url), req = new Request(url);
    if (u.pathname === '/api/work') return workFeedHandler(req, { store: old });
    if (u.pathname === '/api/work-image') return workImageHandler(req, { store: old, env });
    return new Response('Not found', { status: 404 });
  };
  const db = fakeD1(), stores = { portal: blobStore(db, 'portal') };
  const step = async cursor => (await migrateHandler(new Request('https://new/api/migrate', { method: 'POST', headers: { 'x-app-key': K }, body: JSON.stringify({ from: 'https://old.example', step: 'work', cursor }) }), { db, stores, env, fetchImpl: oldFetch })).json();
  for (let round = 0; round < 2; round++) { let r, c = 0; do { r = await step(c); assert.ok(r.ok, r.error); c = r.cursor; } while (!r.done); }
  const f = await feed(stores.portal);
  assert.deepEqual(f.posts.map(p => p.id), ['a', 'b', 'c']);
  assert.equal(f.posts[2].photos.length, 3);
  const ph = await workImageHandler(new Request('https://new' + f.posts[0].photos[1]), { store: stores.portal, env });
  assert.deepEqual([...new Uint8Array(await ph.arrayBuffer())], [9, 1]);
  assert.equal(f.business.link, 'https://x.com');
}
console.log('work tests passed');
