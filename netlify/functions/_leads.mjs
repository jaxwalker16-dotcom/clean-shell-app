// Scout: finds local people asking about detailing in alert emails, digests and RSS feeds.
// Framework-free so it can be tested. Nothing here posts or replies anywhere; replies stay manual.
import crypto from 'node:crypto';
import { publicUrl } from './_lookup.mjs';
import * as webpush from 'web-push';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const authed = (req, env) => env.APP_KEY && safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY);
const clip = (s, n) => String(s ?? '').slice(0, n);
const MAX_ITEMS = 400;

// ---- what counts as a detailing question ----
export const TOPICS = {
  ceramic: ['ceramic coat', 'ceramic coating', 'ceramic', 'paint protection', 'ppf', 'clear bra', 'graphene', 'sealant'],
  correction: ['paint correction', 'swirl', 'swirls', 'scratches out', 'buff out', 'buffing', 'polish my car', 'oxidiz', 'water spot', 'hard water', 'acid wash'],
  interior: ['interior clean', 'interior detail', 'shampoo', 'seats cleaned', 'carpet clean', 'upholster', 'pet hair', 'dog hair', 'stain', 'spilled', 'vomit', 'throw up', 'threw up', 'car seat'],
  odor: ['smell', 'odor', 'odour', 'smoke smell', 'cigarette', 'mildew', 'mold', 'mould', 'musty', 'sour milk', 'ozone'],
  boat: ['boat detail', 'boat clean', 'pontoon', 'marine vinyl', 'jet ski', 'rv detail', 'rv wash', 'camper'],
  headlights: ['headlight', 'foggy headlight', 'cloudy headlight', 'headlight restor'],
  general: ['detailing', 'detailer', 'detail my', 'car detail', 'auto detail', 'mobile detail', 'get my car detailed', 'car cleaned', 'clean my car', 'car wash', 'hand wash', 'wash my car', 'engine bay', 'detail shop'],
};
const ASK = ['recommend', 'recommendation', 'suggest', 'suggestion', 'anyone know', 'does anyone', 'anybody know', 'looking for', 'who do you use', 'who would you', 'need someone', 'need a ', 'can anyone', 'any good', 'best place', 'where can i', 'where do you', 'where to', 'how do i get', 'how can i get', 'help!', 'advice', 'quote', 'how much', 'worth it', 'iso ', 'in search of', 'referral'];
// Other detailers advertising, job posts, sales: skip these.
const NOT_A_LEAD = ['now booking', 'book now', 'book today', 'dm me to book', 'dm to book', 'we offer', 'i offer', 'my detailing business', 'our detailing', 'we specialize', 'link in bio', 'call or text us', 'hiring', 'now hiring', 'job opening', 'for sale', 'selling my', 'obo', 'giveaway', 'promo code', 'discount code', 'spots available', 'openings this week'];
export const TOWNS = ['Holly Springs', 'Canton', 'Woodstock', 'Towne Lake', 'BridgeMill', 'Sixes', 'Hickory Flat', 'Ball Ground', 'Waleska', 'Cherokee', 'Marietta', 'East Cobb', 'Kennesaw', 'Acworth', 'Smyrna', 'Vinings', 'Mableton', 'Austell', 'Powder Springs', 'Cobb', 'Alpharetta', 'Milton', 'Crabapple', 'Roswell', 'Johns Creek', 'Sandy Springs', 'Buckhead', 'Midtown', 'Atlanta', 'Dunwoody', 'Brookhaven', 'Chamblee', 'Decatur', 'Tucker', 'Peachtree Corners', 'Duluth', 'Suwanee', 'Sugar Hill', 'Buford', 'Cumming', 'Forsyth', 'Dawsonville', 'Cartersville', 'Bartow', 'Jasper', 'Big Canoe', 'Ellijay', 'Dallas', 'Hiram', 'Douglasville', 'Lake Lanier', 'Lake Allatoona'];
const has = (t, w) => new RegExp('(^|[^a-z])' + re(w)).test(t);
// Hits that only make sense for vehicles. Others ("ceramic", "smell", "stain") need a car word nearby.
const STRONG = new Set([...TOPICS.general, ...TOPICS.boat, ...TOPICS.headlights, 'paint correction', 'ceramic coat', 'ceramic coating', 'ppf', 'clear bra', 'paint protection']);
const re = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function score(text, extraKeywords = []) {
  const t = ' ' + String(text || '').toLowerCase().replace(/\s+/g, ' ') + ' ';
  const topics = [], hits = [];
  for (const [k, words] of Object.entries(TOPICS)) for (const w of words) if (has(t, w)) { if (!topics.includes(k)) topics.push(k); hits.push(w); }
  for (const w of extraKeywords) { const x = String(w).toLowerCase().trim(); if (x && has(t, x)) { hits.push(x); if (!topics.includes('general')) topics.push('general'); } }
  // "detail" alone is too common ("more detail"); only count car-ish context.
  if (!hits.length) return { score: 0, topics, hits };
  const carish = /\b(car|truck|suv|vehicle|jeep|tesla|van|seats?|paint|boat|rv|camper|minivan|auto|honda|toyota|ford|chevy|bmw|lexus|subaru)s?\b/.test(t) || hits.some(h => STRONG.has(h) || extraKeywords.map(x => String(x).toLowerCase().trim()).includes(h));
  if (!carish) return { score: 0, topics, hits };
  const asking = ASK.some(a => has(t, a)) || /\?/.test(t);
  const promo = NOT_A_LEAD.some(a => has(t, a));
  let s = 40 + Math.min(hits.length, 4) * 10 + (asking ? 35 : 0) - (promo ? 70 : 0);
  if (topics.includes('odor') && !/\b(car|truck|suv|vehicle|van|seat|interior)\b/.test(t)) s -= 40; // house smells aren't ours
  const town = TOWNS.find(x => new RegExp('\\b' + re(x.toLowerCase()) + '\\b').test(t)) || '';
  if (town) s += 10;
  return { score: Math.max(0, Math.min(100, s)), topics, hits: [...new Set(hits)], asking, promo, town };
}

// ---- email parsing ----
export function sourceOf(from, subject = '') {
  const f = String(from || '').toLowerCase(), s = String(subject || '').toLowerCase();
  if (f.includes('nextdoor')) return 'Nextdoor';
  if (f.includes('facebookmail') || f.includes('facebook.com')) return 'Facebook';
  if (f.includes('f5bot') || f.includes('kwatch') || f.includes('syften') || s.includes('reddit')) return 'Reddit';
  if (f.includes('googlealerts') || s.startsWith('google alert')) return 'Google Alert';
  return 'Email';
}
const URL_RE = /https?:\/\/[^\s<>"')\]]+/g;
const junkUrl = u => /unsubscribe|notification_settings|settings|privacy|\/help|\.(png|jpe?g|gif)(\?|$)|list-manage|email_prefs|optout|mailto:|track\/open|\/pixel/i.test(u);
function cleanUrl(u) {
  u = u.replace(/[.,;]+$/, '');
  try { // unwrap Google Alerts / redirect wrappers
    const x = new URL(u);
    const inner = x.searchParams.get('url') || x.searchParams.get('u') || x.searchParams.get('q');
    if (inner && /^https?:\/\//.test(inner) && /google\.|l\.facebook|lm\.facebook/.test(x.hostname)) return inner;
  } catch { return ''; }
  return u;
}
export function htmlToText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, h, t) => ` ${t.replace(/<[^>]+>/g, ' ')} (${h.replace(/&amp;/g, '&')}) `)
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d|\/table)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n');
}
const bestLine = (t, kw) => { const ls = t.split('\n').map(l => l.trim()).filter(Boolean); return ls.find(l => /\?/.test(l) && score(l + ' car', kw).hits.length) || ls.find(l => score(l + ' car', kw).hits.length) || ls[0] || ''; };
// A digest email holds many posts, each followed by its link. Cut the email at each post link,
// score each piece on its own, and keep the ones that look like someone asking for detailing.
export function postsFromEmail({ from, subject, text, html, date, id }, cfg = {}) {
  const body = (html && (!text || text.trim().length < 40 || !URL_RE.test(text)) ? htmlToText(html) : text) || '';
  URL_RE.lastIndex = 0;
  const source = sourceOf(from, subject), min = cfg.minScore ?? 50;
  const segs = []; let last = 0;
  for (const m of body.matchAll(URL_RE)) {
    const url = cleanUrl(m[0]);
    if (!url || junkUrl(url)) continue;
    const chunk = body.slice(last, m.index);
    last = m.index + m[0].length;
    // Several links in a row (photo, author, "View post") belong to the same post.
    if (!chunk.replace(/[<>()\s]|view post|view|reply|see more|read more|open/gi, '').trim() && segs.length) continue;
    segs.push({ text: chunk, url });
  }
  const tail = body.slice(last);
  if (!segs.length) segs.push({ text: body, url: '' });
  else if (score(tail, cfg.keywords).hits.length) segs.push({ text: tail, url: '' });
  const one = segs.length === 1;
  const out = [], seen = new Set();
  for (const sg of segs) {
    const t = sg.text.replace(URL_RE, '').replace(/<\s*>|\(\s*\)|(^|\s)[<>](?=\s|$)/g, ' ').replace(/\b(View post|Reply|See more|Read more)\b/gi, '').replace(/^\s*(Reddit (Posts|Comments)|Hacker News.*)\s*$/gim, '').replace(/\s*\(Keywords?:[^)]*\)/gi, '').replace(/[ \t]+/g, ' ').replace(/\s[(<]\s*$/gm, '').replace(/^\s*[)>]\s?/gm, '').replace(/\n\s*\n\s*(\n\s*)+/g, '\n\n').trim();
    if (!t) continue;
    const sc = score((one ? subject + '\n' : '') + t, cfg.keywords);
    if (!sc.hits.length || sc.score < min) continue;
    const snippet = clip(t.split(/\n\s*\n/).slice(-4).join('\n\n').trim(), 700);
    const key = crypto.createHash('sha1').update(source + '|' + (sg.url ? sg.url.replace(/[?#].*$/, '') : snippet.slice(0, 160).toLowerCase())).digest('hex').slice(0, 16);
    if (seen.has(key)) continue; seen.add(key);
    out.push({ id: key, source, title: clip(one && !['Reddit', 'Google Alert', 'Email'].includes(source) ? subject : bestLine(snippet, cfg.keywords), 160), snippet, url: sg.url, at: Date.parse(date) || Date.now(), foundAt: Date.now(), score: sc.score, topics: sc.topics, hits: sc.hits, asking: sc.asking, town: sc.town, emailId: clip(id, 80), status: 'new' });
  }
  return out;
}

// ---- RSS / Atom (Google Alerts feeds, local forums, news) ----
export function parseFeed(xml) {
  const items = [];
  for (const m of String(xml).matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)) {
    const x = m[0];
    const tag = n => { const r = x.match(new RegExp(`<${n}\\b[^>]*>([\\s\\S]*?)<\\/${n}>`, 'i')); return r ? r[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : ''; };
    const link = (x.match(/<link\b[^>]*href=["']([^"']+)["']/i) || [])[1] || tag('link');
    items.push({ title: htmlToText(htmlToText(tag('title'))).trim(), text: htmlToText(htmlToText(tag('description') || tag('content') || tag('summary'))).trim(), url: cleanUrl(link.replace(/&amp;/g, '&')), date: tag('pubDate') || tag('published') || tag('updated') });
  }
  return items;
}
export function postsFromFeed(xml, feedUrl, cfg = {}) {
  const host = (() => { try { return new URL(feedUrl).hostname.replace(/^www\./, ''); } catch { return 'RSS'; } })();
  const src = /google\./.test(host) ? 'Google Alert' : /reddit/.test(host) ? 'Reddit' : host;
  return parseFeed(xml).map(it => {
    const sc = score(it.title + '\n' + it.text, cfg.keywords);
    if (sc.score < (cfg.minScore ?? 50)) return null;
    const id = crypto.createHash('sha1').update(src + '|' + (it.url || it.title)).digest('hex').slice(0, 16);
    return { id, source: src, title: clip(it.title, 160), snippet: clip(it.text, 700), url: it.url, at: Date.parse(it.date) || Date.now(), foundAt: Date.now(), score: sc.score, topics: sc.topics, hits: sc.hits, asking: sc.asking, town: sc.town, status: 'new' };
  }).filter(Boolean);
}

// ---- storage ----
async function readItems(store) { return (await store.get('items', { type: 'json' })) || []; }
async function readConfig(store) { return (await store.get('config', { type: 'json' })) || { keywords: [], feeds: [], minScore: 50 }; }
export async function addItems(store, found, env = (globalThis.process && process.env) || {}) {
  if (!found.length) return 0;
  const items = await readItems(store);
  const ids = new Set(items.map(i => i.id));
  const fresh = found.filter(f => !ids.has(f.id));
  if (!fresh.length) return 0;
  const all = [...fresh, ...items].sort((a, b) => (b.at || 0) - (a.at || 0));
  // Keep everything Jax acted on; drop the oldest untouched ones first.
  const keep = all.filter(i => i.status !== 'new' && i.status !== 'dismissed').slice(0, 200);
  const rest = all.filter(i => !keep.includes(i)).slice(0, MAX_ITEMS - keep.length);
  await store.setJSON('items', [...keep, ...rest].sort((a, b) => (b.at || 0) - (a.at || 0)));
  await notifyNew(store, fresh, env).catch(() => {});
  return fresh.length;
}

// ---- phone notifications (Web Push; works on iPhone when the app is added to the Home Screen) ----
export async function vapid(store) {
  let k = await store.get('vapid', { type: 'json' });
  if (!k || !k.publicKey) { k = webpush.generateVAPIDKeys(); await store.setJSON('vapid', k); }
  return k;
}
export async function sendPush(store, payload, env = {}, fetchImpl = fetch) {
  const subs = (await store.get('push-subs', { type: 'json' })) || [];
  if (!subs.length) return { sent: 0 };
  const k = await vapid(store);
  const subject = /^https:\/\//.test(env.PUBLIC_URL || '') ? env.PUBLIC_URL : 'https://cleanshellcrm.netlify.app';
  let sent = 0; const dead = [];
  await Promise.all(subs.map(async sub => {
    // Encrypt with web-push, send with fetch (works on both Netlify and Cloudflare).
    try {
      const d = webpush.generateRequestDetails(sub, JSON.stringify(payload), { vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 6 * 3600 });
      const r = await fetchImpl(d.endpoint, { method: d.method, headers: d.headers, body: d.body, signal: AbortSignal.timeout(8000) });
      if (r.status === 404 || r.status === 410) dead.push(sub.endpoint); else if (r.ok) sent++;
    } catch {}
  }));
  if (dead.length) await store.setJSON('push-subs', subs.filter(x => !dead.includes(x.endpoint)));
  return { sent, removed: dead.length };
}
async function notifyNew(store, fresh, env) {
  const asks = fresh.filter(f => f.status === 'new');
  if (!asks.length) return;
  const one = asks[0];
  const body = asks.length === 1 ? clip((one.town ? one.town + ' · ' : '') + (one.title || one.snippet || ''), 140) : asks.slice(0, 3).map(a => `${a.source}${a.town ? ' · ' + a.town : ''}`).join(', ') + (asks.length > 3 ? ` and ${asks.length - 3} more` : '');
  await sendPush(store, { title: asks.length === 1 ? `New ${one.source} post in Scout` : `${asks.length} new posts in Scout`, body, url: '/#/scout', tag: 'scout' }, env || {});
}

// POST /api/leads-ingest  (from the Gmail script, or "paste a post" in the app)
export async function ingestHandler(req, { store, env }) {
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: 'Bad JSON' }, 400);
  const cfg = await readConfig(store);
  const emails = [].concat(body.emails || []).slice(0, 50);
  let found = [];
  for (const e of emails) found.push(...postsFromEmail({ from: clip(e.from, 200), subject: clip(e.subject, 300), text: clip(e.text, 200000), html: clip(e.html, 400000), date: e.date, id: e.id }, cfg));
  // Batch of posts from the Nextdoor watcher (or any helper): [{ source, title, text, url, author, town, at }]
  for (const p of [].concat(body.posts || []).slice(0, 50)) {
    const text = clip(p.text, 4000), title = clip(p.title || text.split('\n')[0], 160), source = clip(/^nextdoor$/i.test(p.source || '') ? 'Nextdoor' : (p.source || 'Pasted'), 40);
    const url = /^https:\/\//.test(p.url || '') ? clip(p.url, 500) : '';
    if (!text && !title) continue;
    const sc = score(title + '\n' + text, cfg.keywords);
    if (sc.promo) continue;
    const key = crypto.createHash('sha1').update(source + '|' + (url ? url.replace(/[?#].*$/, '') : (title + text).slice(0, 160).toLowerCase())).digest('hex').slice(0, 16);
    found.push({ id: key, source, title, snippet: clip(text || title, 700), url, author: clip(p.author, 80), at: Date.parse(p.at) || Date.now(), foundAt: Date.now(), score: Math.max(sc.score, 50), topics: sc.topics.length ? sc.topics : ['general'], hits: sc.hits, asking: true, town: clip(p.town, 40) || sc.town, status: 'new' });
  }
  if (body.manual) {
    const m = body.manual, text = clip(m.text, 4000), sc = score(text, cfg.keywords);
    found.push({ id: crypto.createHash('sha1').update('manual|' + (m.url || text)).digest('hex').slice(0, 16), source: clip(m.source || 'Pasted', 40), title: clip(text.split('\n')[0], 160), snippet: clip(text, 700), url: clip(m.url, 500), author: clip(m.author, 80), at: Date.now(), foundAt: Date.now(), score: Math.max(sc.score, 50), topics: sc.topics.length ? sc.topics : ['general'], hits: sc.hits, asking: true, town: sc.town, status: 'new' });
  }
  const added = await addItems(store, found, env);
  const meta = (await store.get('meta', { type: 'json' })) || {};
  if (emails.length) meta.lastEmailAt = Date.now();
  meta.lastIngestAt = Date.now();
  await store.setJSON('meta', meta);
  return json({ ok: true, scanned: emails.length, matched: found.length, added, items: body.manual ? found : undefined, ids: body.posts ? found.map(f => f.id) : undefined });
}

// Scheduled every 15 minutes: read the RSS feeds Jax added.
export async function runFeeds({ store, fetchImpl = fetch, lookup, env }) {
  const cfg = await readConfig(store);
  const found = [], errors = [];
  for (const f of (cfg.feeds || []).slice(0, 25)) {
    const u = await publicUrl(f, lookup);
    if (!u) { errors.push({ feed: f, error: 'Not a public link' }); continue; }
    try {
      const r = await fetchImpl(u.href, { headers: { 'user-agent': 'CleanShellScout/1.0 (+feed reader)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) { errors.push({ feed: f, error: 'HTTP ' + r.status }); continue; }
      found.push(...postsFromFeed(clip(await r.text(), 3e6), u.href, cfg));
    } catch (e) { errors.push({ feed: f, error: 'Could not reach it' }); }
  }
  const added = await addItems(store, found, env);
  const meta = { ...((await store.get('meta', { type: 'json' })) || {}), lastFeedRunAt: Date.now(), feedErrors: errors };
  await store.setJSON('meta', meta);
  return { added, matched: found.length, errors };
}

// GET /api/leads  → items + config + meta
// POST /api/leads {update:{id,status,note,customerId}} | {config:{...}} | {run:true}
export async function leadsHandler(req, { store, env, fetchImpl, lookup }) {
  if (!authed(req, env)) return json({ error: 'Wrong or missing app key' }, 401);
  if (req.method === 'GET') {
    if (new URL(req.url).searchParams.get('vapid')) return json({ publicKey: (await vapid(store)).publicKey });
    return json({ items: await readItems(store), config: await readConfig(store), meta: (await store.get('meta', { type: 'json' })) || {}, pushCount: ((await store.get('push-subs', { type: 'json' })) || []).length });
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  const body = await req.json().catch(() => null);
  if (!body) return json({ error: 'Bad JSON' }, 400);
  if (body.config) {
    const c = body.config;
    const feeds = [].concat(c.feeds || []).map(f => clip(String(f).trim(), 500)).filter(f => /^https?:\/\//.test(f)).slice(0, 25);
    const keywords = [].concat(c.keywords || []).map(k => clip(String(k).trim().toLowerCase(), 60)).filter(Boolean).slice(0, 60);
    const minScore = Math.max(20, Math.min(90, +c.minScore || 50));
    await store.setJSON('config', { feeds, keywords, minScore });
    return json({ ok: true, config: { feeds, keywords, minScore } });
  }
  if (body.subscribe) {
    const sub = body.subscribe;
    if (!sub || !/^https:\/\//.test(sub.endpoint || '') || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) return json({ error: 'Bad subscription' }, 400);
    const subs = ((await store.get('push-subs', { type: 'json' })) || []).filter(x => x.endpoint !== sub.endpoint);
    subs.push({ endpoint: clip(sub.endpoint, 1000), keys: { p256dh: clip(sub.keys.p256dh, 200), auth: clip(sub.keys.auth, 100) }, device: clip(body.device, 80), at: Date.now() });
    await store.setJSON('push-subs', subs.slice(-10));
    return json({ ok: true, count: subs.length });
  }
  if (body.unsubscribe) { const subs = ((await store.get('push-subs', { type: 'json' })) || []).filter(x => x.endpoint !== body.unsubscribe); await store.setJSON('push-subs', subs); return json({ ok: true, count: subs.length }); }
  if (body.testPush) return json({ ok: true, ...(await sendPush(store, { title: 'Scout notifications are on', body: 'You\'ll get a ping here when someone nearby asks about detailing.', url: '/#/scout', tag: 'scout-test' }, env)) });
  if (body.run) return json({ ok: true, ...(await runFeeds({ store, fetchImpl, lookup, env })) });
  if (body.update) {
    const u = body.update, items = await readItems(store);
    const it = items.find(i => i.id === u.id);
    if (!it) return json({ error: 'Not found' }, 404);
    if (['new', 'replied', 'lead', 'dismissed'].includes(u.status)) { it.status = u.status; it.statusAt = Date.now(); }
    if (u.customerId != null) it.customerId = clip(u.customerId, 40);
    if (u.reply != null) it.reply = clip(u.reply, 2000);
    await store.setJSON('items', items);
    return json({ ok: true, item: it });
  }
  if (body.clearDismissed) { await store.setJSON('items', (await readItems(store)).filter(i => i.status !== 'dismissed')); return json({ ok: true }); }
  return json({ error: 'Nothing to do' }, 400);
}
