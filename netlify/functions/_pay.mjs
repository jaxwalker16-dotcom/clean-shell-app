// Tap to Pay through the Square app (Square Point of Sale API).
// The CRM opens the Square app with the job's amount and a random `state` token. When the charge ends,
// Square opens square-done.html, which posts the result here. On iPhone that page opens in Safari, not in
// the Home Screen app, so the app can't see it directly: it asks here for its token when it comes back.
// Only the token, the outcome and Square's transaction id are kept; nothing about the customer.
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const okState = s => /^[A-Za-z0-9_-]{16,64}$/.test(String(s || ''));
const clip = (s, n) => String(s ?? '').replace(/[^\w.:-]/g, '').slice(0, n);
export const PAY_TTL = 2 * 24 * 3600e3;

// POST /api/pay-result { state, status: 'ok'|'error', transactionId?, clientTransactionId?, errorCode? } (public: the token is the secret)
// GET  /api/pay-result?state=… → { found: false } or { found: true, status, transactionId, errorCode, at }
export async function payResultHandler(req, { store, now = () => Date.now() }) {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const state = url.searchParams.get('state');
    if (!okState(state)) return json({ error: 'Bad state' }, 400);
    const r = await store.get('pay/' + state, { type: 'json' });
    if (!r || now() - r.at > PAY_TTL) return json({ found: false });
    return json({ found: true, ...r });
  }
  if (req.method !== 'POST') return json({ error: 'GET or POST' }, 405);
  const b = await req.json().catch(() => null);
  if (!b || !okState(b.state)) return json({ error: 'Bad state' }, 400);
  const status = b.status === 'ok' ? 'ok' : 'error';
  // A result is final: a second post for the same token (a reload of the page) doesn't change it.
  const rec = { status, transactionId: clip(b.transactionId, 80), clientTransactionId: clip(b.clientTransactionId, 80), errorCode: clip(b.errorCode, 60), at: now() };
  await store.setJSON('pay/' + b.state, rec, { onlyIfNew: true });
  return json({ ok: true });
}
