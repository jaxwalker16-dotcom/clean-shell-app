// Product lookup: fetch a product page server-side and pull out name, brand, price, size, image.
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';

const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
function safeEqual(a, b) { const x = Buffer.from(a || ''), y = Buffer.from(b || ''); return x.length === y.length && crypto.timingSafeEqual(x, y); }
const privateIp = ip => net.isIPv4(ip) ? /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) : /^(::1|fc|fd|fe80|::ffff:(10|127|192\.168|169\.254)\.)/i.test(ip);
export async function publicUrl(raw, lookup = dns.lookup) {
  let u; try { u = new URL(String(raw).trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol) || (u.port && !['80', '443'].includes(u.port)) || /^(localhost|.*\.local|.*\.internal)$/i.test(u.hostname)) return null;
  const addrs = net.isIP(u.hostname) ? [{ address: u.hostname }] : await lookup(u.hostname, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some(a => privateIp(a.address))) return null;
  return u;
}
async function readCapped(res, max) {
  const reader = res.body.getReader(); const chunks = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > max) { reader.cancel(); break; } chunks.push(value); }
  return Buffer.concat(chunks.map(c => Buffer.from(c)));
}
const decode = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
export function extract(html, pageUrl) {
  const out = {};
  const meta = (attr, name) => { const m = html.match(new RegExp(`<meta[^>]+${attr}=["']${name}["'][^>]*>`, 'i')); if (!m) return ''; const c = m[0].match(/content=["']([^"']*)["']/i); return c ? decode(c[1]) : ''; };
  // JSON-LD Product
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data; try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const items = [].concat(data, data && data['@graph'] || []).flat();
    const p = items.find(x => x && [].concat(x['@type'] || []).some(t => /Product/i.test(t)));
    if (!p) continue;
    out.name = out.name || decode(p.name);
    const br = p.brand; out.brand = out.brand || decode(typeof br === 'string' ? br : br && (br.name || (Array.isArray(br) && br[0] && br[0].name)));
    const img = [].concat(p.image || [])[0]; out.image = out.image || (typeof img === 'string' ? img : img && img.url);
    const off = [].concat(p.offers || [])[0] || {}; const price = off.price ?? off.lowPrice ?? (off.priceSpecification && off.priceSpecification.price);
    if (price != null && !out.price) out.price = parseFloat(String(price).replace(/[^0-9.]/g, '')) || undefined;
    out.description = out.description || decode(p.description).slice(0, 300);
    out.size = out.size || decode(p.size || (p.weight && (p.weight.value + ' ' + (p.weight.unitText || p.weight.unitCode || ''))));
  }
  out.name = out.name || meta('property', 'og:title') || meta('name', 'twitter:title') || decode((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1]);
  out.image = out.image || meta('property', 'og:image') || meta('name', 'twitter:image');
  out.store = meta('property', 'og:site_name');
  if (!out.price) { const p = meta('property', 'product:price:amount') || meta('property', 'og:price:amount') || meta('itemprop', 'price'); if (p) out.price = parseFloat(p.replace(/[^0-9.]/g, '')) || undefined; }
  out.brand = out.brand || meta('property', 'product:brand') || meta('property', 'og:brand');
  out.description = out.description || meta('property', 'og:description') || meta('name', 'description');
  if (out.image) { try { out.image = new URL(out.image, pageUrl).href; } catch { delete out.image; } }
  for (const k of Object.keys(out)) if (out[k] === '' || out[k] == null) delete out[k];
  return out;
}
export async function lookupHandler(req, { env, fetchImpl = fetch, lookup }) {
  if (!env.APP_KEY || !safeEqual(req.headers.get('x-app-key') || '', env.APP_KEY)) return json({ error: 'Wrong or missing app key' }, 401);
  const q = new URL(req.url).searchParams;
  const headers = { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', accept: 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8', 'accept-language': 'en-US,en;q=0.9' };
  const target = await publicUrl(q.get('img') || q.get('url'), lookup);
  if (!target) return json({ error: 'That link doesn\'t look like a public web page' }, 400);
  let res;
  try { res = await fetchImpl(target.href, { headers, redirect: 'follow', signal: AbortSignal.timeout(9000) }); }
  catch { return json({ error: 'Couldn\'t reach that page' }, 502); }
  if (res.url && !(await publicUrl(res.url, lookup))) return json({ error: 'Redirected somewhere unsafe' }, 400);
  if (q.get('img')) {
    const type = (res.headers.get('content-type') || '').split(';')[0];
    if (!res.ok || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) return json({ error: 'Not an image' }, 415);
    const buf = await readCapped(res, 4e6);
    return new Response(buf, { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  }
  if (!res.ok) return json({ error: `The store blocked the lookup (${res.status})`, blocked: true }, 502);
  const html = (await readCapped(res, 2.5e6)).toString('utf8');
  return json({ ok: true, ...extract(html, res.url || target.href) });
}
