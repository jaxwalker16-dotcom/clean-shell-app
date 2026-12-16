// Recent work: finished jobs Jax chooses to show on his website (cleanshelldetailing.com).
// The CRM uploads the photos and a short post; the website shows them through work-embed.js or work.html.
// Framework-free so it can be tested; storage is the same 'portal' store the customer portal uses.
import crypto from 'node:crypto';

const MAX_POSTS = 100, MAX_PHOTOS = 10;
const okId = id => /^[A-Za-z0-9_-]{1,64}$/.test(String(id || ''));
const okN = n => /^\d{1,2}$/.test(String(n ?? '')) && +n < MAX_PHOTOS;
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n).trim();
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const authed = (req, env) => !!env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });
// The feed is public on purpose: any site (the Squarespace site, its preview domain) may read it.
const OPEN = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' };

const photoUrl = (p, n) => `/api/work-image?id=${p.id}&n=${n}&v=${p.updatedAt || 0}`;
const publicPost = p => ({ id: p.id, title: p.title, text: p.text, town: p.town, date: p.date, service: p.service, vehicle: p.vehicle, photos: Array.from({ length: p.photos }, (_, n) => photoUrl(p, n)) });

// GET /api/work → { business, posts } (public)
export async function workFeedHandler(req, { store }) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN });
  if (req.method !== 'GET') return json({ error: 'GET only' }, 405, OPEN);
  const posts = (await store.get('work', { type: 'json' })) || [];
  const business = (await store.get('work-biz', { type: 'json' })) || { name: 'Clean Shell Detailing' };
  const limit = Math.max(1, Math.min(MAX_POSTS, +new URL(req.url).searchParams.get('limit') || MAX_POSTS));
  return json({ business, posts: posts.slice(0, limit).map(publicPost) }, 200, { ...OPEN, 'cache-control': 'public, max-age=120' });
}

// POST /api/work-image?id=<post>&n=<0-9> (APP_KEY): one photo. GET: the photo (public).
export async function workImageHandler(req, { store, env }) {
  const url = new URL(req.url), id = url.searchParams.get('id'), n = url.searchParams.get('n');
  if (req.method === 'POST') {
    if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
    if (!okId(id) || !okN(n)) return json({ error: 'Bad id' }, 400);
    const type = (req.headers.get('content-type') || 'image/jpeg').split(';')[0];
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: 'Images only' }, 415);
    const buf = await req.arrayBuffer();
    if (!buf.byteLength) return json({ error: 'Empty image' }, 400);
    if (buf.byteLength > 4e6) return json({ error: 'Image too big' }, 413);
    await store.set(`work-img/${id}/${n}`, buf, { metadata: { type } });
    return json({ ok: true });
  }
  if (!okId(id) || !okN(n)) return new Response('Not found', { status: 404 });
  const r = await store.getWithMetadata(`work-img/${id}/${n}`, { type: 'arrayBuffer' });
  if (!r || !r.data) return new Response('Not found', { status: 404 });
  // URLs carry ?v=<updatedAt>, so a changed post gets new URLs and old copies can be cached for a long time.
  return new Response(r.data, { headers: { 'content-type': (r.metadata && r.metadata.type) || 'image/jpeg', 'cache-control': 'public, max-age=2592000', 'access-control-allow-origin': '*' } });
}

// POST /api/work-publish (APP_KEY)
//   { post: { id, title, text, town, date, service, vehicle, photos }, business? } → add or replace the post
//   { remove: id } → take it off the website
export async function workPublishHandler(req, { store, env, now = () => Date.now() }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const b = await req.json().catch(() => null);
  if (!b) return json({ error: 'Bad JSON' }, 400);
  const posts = (await store.get('work', { type: 'json' })) || [];
  if (b.remove != null) {
    if (!okId(b.remove)) return json({ error: 'Bad id' }, 400);
    const old = posts.find(p => p.id === b.remove);
    await store.setJSON('work', posts.filter(p => p.id !== b.remove));
    if (old && store.delete) for (let n = 0; n < MAX_PHOTOS; n++) await store.delete(`work-img/${old.id}/${n}`).catch(() => {});
    return json({ ok: true, removed: !!old });
  }
  const p = b.post || {};
  if (!okId(p.id)) return json({ error: 'Bad id' }, 400);
  const photos = Math.floor(+p.photos);
  if (!(photos >= 1 && photos <= MAX_PHOTOS)) return json({ error: 'Add at least one photo' }, 400);
  // Every photo must already be uploaded, so the website never shows a broken image.
  for (let n = 0; n < photos; n++) if (!(await store.getWithMetadata(`work-img/${p.id}/${n}`, { type: 'arrayBuffer' }))) return json({ error: 'A photo did not upload. Try again.' }, 409);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(p.date || '') ? p.date : new Date(now()).toISOString().slice(0, 10);
  const post = { id: p.id, title: clip(p.title, 120), text: clip(p.text, 1500), town: clip(p.town, 60), date, service: clip(p.service, 160), vehicle: clip(p.vehicle, 80), photos, updatedAt: now() };
  const list = [post, ...posts.filter(x => x.id !== post.id)].sort((x, y) => (y.date || '').localeCompare(x.date || '') || y.updatedAt - x.updatedAt);
  const dropped = list.slice(MAX_POSTS);
  await store.setJSON('work', list.slice(0, MAX_POSTS));
  if (store.delete) for (const d of dropped) for (let n = 0; n < MAX_PHOTOS; n++) await store.delete(`work-img/${d.id}/${n}`).catch(() => {});
  // Leftover photos from an earlier, bigger version of this post
  if (store.delete) for (let n = photos; n < MAX_PHOTOS; n++) await store.delete(`work-img/${post.id}/${n}`).catch(() => {});
  if (b.business && typeof b.business === 'object') {
    const link = clip(b.business.link, 200), phone = clip(b.business.phone, 40);
    await store.setJSON('work-biz', { name: clip(b.business.name, 80) || 'Clean Shell Detailing', link: link ? (/^https?:\/\//i.test(link) ? link : 'https://' + link) : '', phone });
  }
  return json({ ok: true, post: publicPost(post) });
}
