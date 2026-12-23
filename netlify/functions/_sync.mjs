// Keeps the app's data in one place online so every device sees the same clients, jobs and settings.
// Each store is one JSON blob: { items: { [id]: { rec, at, del, srv } } }. Newest edit (by `at`) wins.
import crypto from 'node:crypto';

export const SYNC_STORES = ['jobs', 'customers', 'expenses', 'products', 'network', 'kv'];
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const authed = (req, env) => env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const okId = id => typeof id === 'string' && id.length > 0 && id.length <= 120;

async function readStore(store, s) {
  const r = typeof store.getWithMetadata === 'function' ? await store.getWithMetadata('db/' + s, { type: 'json' }) : { data: await store.get('db/' + s, { type: 'json' }) };
  return { data: (r && r.data) || { items: {} }, etag: r && r.etag };
}
async function writeStore(store, s, data, etag) {
  const opts = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
  const res = await store.setJSON('db/' + s, data, opts);
  return !res || res.modified !== false;
}

export async function syncHandler(req, { store, env, now = () => Date.now() }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const t = now();
    if (url.searchParams.get('count')) {
      let n = 0; for (const s of SYNC_STORES) { const { data } = await readStore(store, s); n += Object.values(data.items).filter(x => !x.del && s !== 'kv').length; }
      return json({ count: n, now: t });
    }
    const since = +url.searchParams.get('since') || 0, changes = [];
    for (const s of SYNC_STORES) {
      const { data } = await readStore(store, s);
      for (const [id, x] of Object.entries(data.items)) if ((x.srv || 0) > since) changes.push({ s, id, rec: x.del ? null : x.rec, at: x.at });
    }
    return json({ now: t, changes });
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.changes)) return json({ error: 'Bad JSON' }, 400);
  if (body.changes.length > 500) return json({ error: 'Too many changes at once' }, 413);
  const by = {};
  for (const c of body.changes) {
    if (!SYNC_STORES.includes(c.s) || !okId(c.id) || !(+c.at > 0)) continue;
    if (c.rec != null && (typeof c.rec !== 'object' || JSON.stringify(c.rec).length > 200000)) continue;
    (by[c.s] = by[c.s] || []).push(c);
  }
  let applied = 0;
  for (const [s, list] of Object.entries(by)) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const { data, etag } = await readStore(store, s), t = now(); let n = 0;
      for (const c of list) {
        const cur = data.items[c.id];
        if (cur && cur.at > +c.at) continue;
        data.items[c.id] = c.rec == null ? { del: true, at: +c.at, srv: t } : { rec: c.rec, at: +c.at, srv: t };
        n++;
      }
      if (!n) break;
      if (await writeStore(store, s, data, etag)) { applied += n; break; }
      if (attempt === 5) return json({ error: 'Busy, try again' }, 503);
    }
  }
  return json({ ok: true, applied, now: now() });
}

// Same as scheduleReader in cloudflare/d1.mjs, for Netlify's storage.
export const scheduleReader = store => async () => {
  const [jobs, network, kv] = await Promise.all(['jobs', 'network', 'kv'].map(async s => Object.entries((await readStore(store, s)).data.items).map(([id, x]) => ({ id, rec: x.del ? null : x.rec }))));
  return { jobs, network: network.map(r => r.rec).filter(Boolean), settings: (kv.find(r => r.id === 'settings') || {}).rec || {} };
};
