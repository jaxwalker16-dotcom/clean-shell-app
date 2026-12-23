// Cloudflare storage for the CRM, in one free D1 (SQLite) database.
// - blobStore(db, name) behaves like the Netlify Blobs store the shared handlers already use
//   (get / getWithMetadata / set / setJSON with onlyIfNew / onlyIfMatch), so they run unchanged.
// - syncHandlerD1 is the cross-device sync, one row per record, so each poll reads only what changed.
import crypto from 'node:crypto';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS blobs (ns TEXT NOT NULL, k TEXT NOT NULL, v TEXT, bin INTEGER NOT NULL DEFAULT 0, meta TEXT, etag TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (ns, k))`,
  `CREATE TABLE IF NOT EXISTS chunks (ns TEXT NOT NULL, k TEXT NOT NULL, etag TEXT NOT NULL, i INTEGER NOT NULL, v TEXT NOT NULL, PRIMARY KEY (ns, k, etag, i))`,
  `CREATE TABLE IF NOT EXISTS sync (s TEXT NOT NULL, id TEXT NOT NULL, rec TEXT, at INTEGER NOT NULL, del INTEGER NOT NULL DEFAULT 0, srv INTEGER NOT NULL, PRIMARY KEY (s, id))`,
  `CREATE INDEX IF NOT EXISTS sync_srv ON sync (srv)`,
];
const ready = new WeakMap();
export function ensureSchema(db) {
  if (!ready.has(db)) ready.set(db, db.batch(SCHEMA.map(q => db.prepare(q))).catch(e => { ready.delete(db); throw e; }));
  return ready.get(db);
}

// D1 rows top out at 2 MB, so bigger values are split. 500k characters stays under that even for emoji-heavy text.
export const CHUNK = 500000;
const toText = v => {
  if (typeof v === 'string') return { text: v, bin: 0 };
  const u = v instanceof ArrayBuffer ? new Uint8Array(v) : ArrayBuffer.isView(v) ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : null;
  if (!u) return { text: String(v), bin: 0 };
  return { text: Buffer.from(u).toString('base64'), bin: 1 };
};
function fromText(text, bin, type) {
  if (type === 'arrayBuffer') { const b = bin ? Buffer.from(text, 'base64') : Buffer.from(text, 'utf8'); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
  const s = bin ? Buffer.from(text, 'base64').toString('utf8') : text;
  if (type === 'json') { try { return JSON.parse(s); } catch { return null; } }
  return s;
}

// Split long text without cutting an emoji (a surrogate pair) in half.
function split(text) {
  const out = [];
  for (let i = 0; i < text.length;) {
    let end = Math.min(i + CHUNK, text.length);
    const c = text.charCodeAt(end - 1);
    if (end < text.length && c >= 0xd800 && c <= 0xdbff) end--;
    out.push(text.slice(i, end)); i = end;
  }
  return out;
}

export function blobStore(db, ns) {
  async function read(key) {
    await ensureSchema(db);
    for (let attempt = 0; attempt < 4; attempt++) {
      const row = await db.prepare('SELECT v, bin, meta, etag, n FROM blobs WHERE ns = ? AND k = ?').bind(ns, key).first();
      if (!row) return null;
      if (!row.n) return row;
      const { results } = await db.prepare('SELECT v FROM chunks WHERE ns = ? AND k = ? AND etag = ? ORDER BY i').bind(ns, key, row.etag).all();
      if (results.length === row.n) return { ...row, v: results.map(r => r.v).join('') };
      // replaced while we were reading: read again
    }
    return null;
  }
  async function write(key, value, opts = {}) {
    await ensureSchema(db);
    const { text, bin } = toText(value), etag = crypto.randomUUID(), meta = opts.metadata ? JSON.stringify(opts.metadata) : null;
    const parts = text.length > CHUNK ? split(text) : null;
    const v = parts ? null : text, n = parts ? parts.length : 0;
    let head;
    if (opts.onlyIfMatch) head = db.prepare('UPDATE blobs SET v = ?, bin = ?, meta = ?, etag = ?, n = ? WHERE ns = ? AND k = ? AND etag = ?').bind(v, bin, meta, etag, n, ns, key, opts.onlyIfMatch);
    else if (opts.onlyIfNew) head = db.prepare('INSERT INTO blobs (ns, k, v, bin, meta, etag, n) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ns, k) DO NOTHING').bind(ns, key, v, bin, meta, etag, n);
    else head = db.prepare('INSERT INTO blobs (ns, k, v, bin, meta, etag, n) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ns, k) DO UPDATE SET v = excluded.v, bin = excluded.bin, meta = excluded.meta, etag = excluded.etag, n = excluded.n').bind(ns, key, v, bin, meta, etag, n);
    if (parts) {
      // New pieces go in under the new etag first; the head row only points at them once they're all there.
      for (let i = 0; i < parts.length; i += 20) await db.batch(parts.slice(i, i + 20).map((p, j) => db.prepare('INSERT INTO chunks (ns, k, etag, i, v) VALUES (?, ?, ?, ?, ?)').bind(ns, key, etag, i + j, p)));
    }
    const res = await head.run();
    const modified = !!(res.meta && res.meta.changes);
    // Clean up pieces of older versions (or ours, if the write lost a race).
    await db.prepare(modified ? 'DELETE FROM chunks WHERE ns = ? AND k = ? AND etag != ?' : 'DELETE FROM chunks WHERE ns = ? AND k = ? AND etag = ?').bind(ns, key, etag).run();
    return { modified, etag: modified ? etag : undefined };
  }
  return {
    async get(key, { type } = {}) { const r = await read(key); return r ? fromText(r.v, r.bin, type) : null; },
    async getWithMetadata(key, { type } = {}) {
      const r = await read(key); if (!r) return null;
      let metadata = {}; try { metadata = r.meta ? JSON.parse(r.meta) : {}; } catch {}
      return { data: fromText(r.v, r.bin, type), etag: r.etag, metadata };
    },
    set: (key, value, opts) => write(key, value, opts),
    setJSON: (key, value, opts) => write(key, JSON.stringify(value), opts),
    async delete(key) { await ensureSchema(db); await db.batch([db.prepare('DELETE FROM blobs WHERE ns = ? AND k = ?').bind(ns, key), db.prepare('DELETE FROM chunks WHERE ns = ? AND k = ?').bind(ns, key)]); },
    async keys(prefix = '') { await ensureSchema(db); const { results } = await db.prepare("SELECT k FROM blobs WHERE ns = ? AND substr(k, 1, ?) = ?").bind(ns, prefix.length, prefix).all(); return results.map(r => r.k); },
  };
}

// ---- cross-device sync (same API and rules as netlify/functions/_sync.mjs: newest edit by `at` wins) ----
export const SYNC_STORES = ['jobs', 'customers', 'expenses', 'products', 'network', 'kv'];
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
export const authed = (req, env) => !!env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const okId = id => typeof id === 'string' && id.length > 0 && id.length <= 120;
const UPSERT = 'INSERT INTO sync (s, id, rec, at, del, srv) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (s, id) DO UPDATE SET rec = excluded.rec, at = excluded.at, del = excluded.del, srv = excluded.srv WHERE excluded.at >= sync.at';
const FORCE = 'INSERT INTO sync (s, id, rec, at, del, srv) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (s, id) DO UPDATE SET rec = excluded.rec, at = excluded.at, del = excluded.del, srv = excluded.srv';

// rows: [{ s, id, rec (object or null), at }]. force: replace even if the stored copy is newer.
export async function upsertSync(db, rows, srv, { force = false } = {}) {
  await ensureSchema(db);
  let applied = 0;
  for (let i = 0; i < rows.length; i += 50) {
    const res = await db.batch(rows.slice(i, i + 50).map(c => db.prepare(force ? FORCE : UPSERT).bind(c.s, c.id, c.rec == null ? null : JSON.stringify(c.rec), +c.at, c.rec == null ? 1 : 0, srv)));
    for (const r of res) applied += (r.meta && r.meta.changes) || 0;
  }
  return applied;
}

export async function syncHandlerD1(req, { db, env, now = () => Date.now() }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  await ensureSchema(db);
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const t = now();
    if (url.searchParams.get('count')) {
      const r = await db.prepare("SELECT COUNT(*) AS n FROM sync WHERE del = 0 AND s != 'kv'").first();
      return json({ count: (r && r.n) || 0, now: t });
    }
    const since = +url.searchParams.get('since') || 0;
    const { results } = await db.prepare('SELECT s, id, rec, at, del FROM sync WHERE srv > ?').bind(since).all();
    const changes = results.map(x => ({ s: x.s, id: x.id, rec: x.del ? null : JSON.parse(x.rec), at: x.at }));
    return json({ now: t, changes });
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.changes)) return json({ error: 'Bad JSON' }, 400);
  if (body.changes.length > 500) return json({ error: 'Too many changes at once' }, 413);
  const rows = [];
  for (const c of body.changes) {
    if (!SYNC_STORES.includes(c.s) || !okId(c.id) || !(+c.at > 0)) continue;
    if (c.rec != null && (typeof c.rec !== 'object' || JSON.stringify(c.rec).length > 200000)) continue;
    rows.push(c);
  }
  const applied = await upsertSync(db, rows, now());
  return json({ ok: true, applied, now: now() });
}

// What the public booking page needs to know which times are open: jobs (deleted ones as rec: null), networking events and settings.
export const scheduleReader = db => async () => {
  await ensureSchema(db);
  const { results } = await db.prepare("SELECT s, id, rec, del FROM sync WHERE s IN ('jobs', 'network') OR (s = 'kv' AND id = 'settings')").all();
  const rows = results.map(r => ({ s: r.s, id: r.id, rec: r.del || !r.rec ? null : JSON.parse(r.rec) }));
  return { jobs: rows.filter(r => r.s === 'jobs'), network: rows.filter(r => r.s === 'network' && r.rec).map(r => r.rec), settings: (rows.find(r => r.s === 'kv') || {}).rec || {} };
};
