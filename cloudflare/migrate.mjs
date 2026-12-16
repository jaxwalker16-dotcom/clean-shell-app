// One-time move from the old Netlify address. The app calls POST /api/migrate step by step;
// this server fetches each piece from the old address (with the same APP_KEY) and saves it here.
// Running it again is safe: nothing is duplicated and newer edits made here are kept.
import { authed, upsertSync, ensureSchema } from './d1.mjs';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const STEPS = ['sync', 'leads', 'inbox', 'booking', 'photos', 'work', 'sms'];
const PHOTO_RE = /\/api\/quote-photo\?id=([0-9a-f-]{36}-\d)/g;
const PER_CALL = 30; // the free plan allows 50 outside fetches per request

export async function migrateHandler(req, { db, stores, env, fetchImpl = fetch, now = () => Date.now() }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: 'Bad JSON' }, 400);
  let from; try { from = new URL(String(b.from || '').trim()); } catch {}
  if (!from || from.protocol !== 'https:') return json({ error: 'Type the old address, starting with https://' }, 400);
  if (from.host === new URL(req.url).host) return json({ error: 'That is this address. Type the old one.' }, 400);
  const base = from.origin;
  const old = async (path, { soft = false, buf = false } = {}) => {
    let r;
    try { r = await fetchImpl(base + path, { headers: { 'x-app-key': env.APP_KEY }, signal: AbortSignal.timeout(15000) }); }
    catch { throw Object.assign(new Error('The old address isn\'t answering. If Netlify paused it, try again once it\'s back.'), { status: 502 }); }
    if (r.status === 401) throw Object.assign(new Error('The old address turned down the app key. Use the same APP_KEY on Cloudflare as on Netlify.'), { status: 502 });
    if (soft && r.status >= 400 && r.status < 500) return null;
    if (!r.ok) throw Object.assign(new Error(`The old address answered ${r.status}. If Netlify paused it, try again once it's back.`), { status: 502 });
    if (buf) return { buf: await r.arrayBuffer(), type: r.headers.get('content-type') || 'image/jpeg' };
    const j = await r.json().catch(() => null);
    if (!j) throw Object.assign(new Error('The old address sent back a page instead of data. It may be paused.'), { status: 502 });
    return j;
  };
  await ensureSchema(db);
  const step = b.step, cursor = +b.cursor || 0;
  try {
    if (step === 'sync') {
      const r = await old('/api/sync?since=0');
      const rows = (r.changes || []).filter(c => c && c.s && c.id && +c.at > 0);
      const t = now();
      // Records keep the newest edit. Settings, price list and quote requests come over as they were on the old site
      // (dated now so every device takes them), since a new install may already have saved blank defaults here.
      const kv = rows.filter(c => c.s === 'kv' && c.rec != null).map(c => ({ ...c, at: Math.max(+c.at, t) }));
      const applied = await upsertSync(db, rows.filter(c => c.s !== 'kv'), t) + await upsertSync(db, kv, t, { force: true });
      return json({ ok: true, done: true, found: rows.length, applied });
    }
    if (step === 'leads') {
      const r = await old('/api/leads');
      const store = stores.leads, mine = (await store.get('items', { type: 'json' })) || [], have = new Set(mine.map(i => i.id));
      const add = (r.items || []).filter(i => i && i.id && !have.has(i.id));
      if (add.length) await store.setJSON('items', [...mine, ...add].sort((a, c) => (c.at || 0) - (a.at || 0)));
      if (r.config && !(await store.get('config', { type: 'json' }))) await store.setJSON('config', r.config);
      if (r.meta && !(await store.get('meta', { type: 'json' }))) await store.setJSON('meta', r.meta);
      return json({ ok: true, done: true, found: (r.items || []).length, applied: add.length });
    }
    if (step === 'inbox') {
      const r = await old('/api/portal-inbox');
      const store = stores.portal, mine = (await store.get('inbox', { type: 'json' })) || [], have = new Set(mine.map(e => e.id));
      const add = (r.events || []).filter(e => e && e.id && !have.has(e.id));
      if (add.length) await store.setJSON('inbox', [...mine, ...add].sort((a, c) => (a.at || 0) - (c.at || 0)).slice(-300));
      return json({ ok: true, done: true, found: (r.events || []).length, applied: add.length });
    }
    if (step === 'booking') {
      const store = stores.portal;
      if (await store.get('booking', { type: 'json' })) return json({ ok: true, done: true, found: 0, applied: 0 });
      const r = await old('/api/booking', { soft: true });
      if (r && !r.error) { await store.setJSON('booking', r); return json({ ok: true, done: true, found: 1, applied: 1 }); }
      return json({ ok: true, done: true, found: 0, applied: 0 });
    }
    if (step === 'photos') {
      // Website quote photos, wherever they're referenced: saved quote requests and anything still in the inbox.
      const ids = new Set(), scan = s => { for (const m of String(s || '').matchAll(PHOTO_RE)) ids.add(m[1]); };
      const { results } = await db.prepare("SELECT rec FROM sync WHERE s = 'kv' AND del = 0").all();
      for (const x of results) scan(x.rec);
      scan(JSON.stringify((await stores.portal.get('inbox', { type: 'json' })) || []));
      const gone = new Set((await stores.portal.get('moved-missing', { type: 'json' })) || []);
      const have = new Set((await stores.portal.keys('quote-img/')).map(k => k.slice(10)));
      const todo = [...ids].filter(id => !have.has(id) && !gone.has(id)).sort();
      let applied = 0, missing = 0;
      for (const id of todo.slice(0, PER_CALL)) {
        const p = await old('/api/quote-photo?id=' + id, { soft: true, buf: true });
        if (!p) { missing++; gone.add(id); continue; } // no longer on the old site
        await stores.portal.set('quote-img/' + id, p.buf, { metadata: { type: p.type } }); applied++;
      }
      if (missing) await stores.portal.setJSON('moved-missing', [...gone]);
      return json({ ok: true, done: todo.length <= PER_CALL, found: ids.size, applied, missing, left: Math.max(0, todo.length - PER_CALL) });
    }
    if (step === 'work') {
      // Website gallery posts and their photos, two posts per call (up to 20 photo fetches).
      const r = await old('/api/work', { soft: true });
      const posts = ((r && r.posts) || []).filter(p => p && /^[A-Za-z0-9_-]{1,64}$/.test(p.id || '') && Array.isArray(p.photos) && p.photos.length);
      const store = stores.portal, mine = (await store.get('work', { type: 'json' })) || [], have = new Set(mine.map(p => p.id));
      let applied = 0;
      for (const p of posts.slice(cursor, cursor + 2)) {
        if (have.has(p.id)) continue;
        const n = Math.min(p.photos.length, 10); let ok = true;
        for (let i = 0; i < n; i++) {
          const img = await old(`/api/work-image?id=${p.id}&n=${i}`, { soft: true, buf: true });
          if (!img) { ok = false; break; }
          await store.set(`work-img/${p.id}/${i}`, img.buf, { metadata: { type: img.type } });
        }
        if (!ok) continue;
        const keep = k => String(p[k] ?? '').slice(0, k === 'text' ? 1500 : 160);
        mine.push({ id: p.id, title: keep('title'), text: keep('text'), town: keep('town'), date: /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : '', service: keep('service'), vehicle: keep('vehicle'), photos: n, updatedAt: now() });
        have.add(p.id); applied++;
      }
      if (applied) await store.setJSON('work', mine.sort((x, y) => (y.date || '').localeCompare(x.date || '')).slice(0, 100));
      if (r && r.business && !(await store.get('work-biz', { type: 'json' }))) await store.setJSON('work-biz', r.business);
      const next = cursor + 2;
      return json({ ok: true, done: next >= posts.length, cursor: next, found: posts.length, applied });
    }
    if (step === 'sms') {
      const r = await old('/api/sms-threads', { soft: true });
      const idx = (r && r.threads) || {}, phones = Object.keys(idx).sort(), store = stores.sms;
      let applied = 0;
      for (const d of phones.slice(cursor, cursor + PER_CALL)) {
        const t = await old('/api/sms-threads?phone=' + encodeURIComponent(d), { soft: true }).catch(() => null);
        if (!t || !Array.isArray(t.messages)) continue;
        const mine = (await store.get('t/' + d, { type: 'json' })) || { phone: t.phone, messages: [] };
        const seen = new Set(mine.messages.map(m => m.sid || m.at + '|' + m.body));
        const merged = [...t.messages.filter(m => !seen.has(m.sid || m.at + '|' + m.body)), ...mine.messages].sort((a, c) => (a.at || 0) - (c.at || 0)).slice(-500);
        await store.setJSON('t/' + d, { ...mine, messages: merged }); applied++;
      }
      const next = cursor + PER_CALL, done = next >= phones.length;
      if (done && phones.length) { const mine = (await store.get('index', { type: 'json' })) || {}; await store.setJSON('index', { ...idx, ...mine }); }
      return json({ ok: true, done, cursor: next, found: phones.length, applied });
    }
    return json({ error: 'Unknown step' }, 400);
  } catch (e) {
    return json({ error: e.message || 'Move failed' }, e.status || 500);
  }
}
