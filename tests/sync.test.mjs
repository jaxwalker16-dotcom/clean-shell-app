import assert from 'node:assert/strict';
import { syncHandler } from '../netlify/functions/_sync.mjs';
function memStore() {
  const m = new Map(); let v = 0;
  return {
    async getWithMetadata(k) { const x = m.get(k); return x ? { data: JSON.parse(x.d), etag: x.e } : null; },
    async setJSON(k, val, o = {}) { const x = m.get(k); if (o.onlyIfMatch && (!x || x.e !== o.onlyIfMatch)) return { modified: false }; if (o.onlyIfNew && x) return { modified: false }; m.set(k, { d: JSON.stringify(val), e: 'e' + (++v) }); return { modified: true }; },
  };
}
const env = { APP_KEY: 'k' }, store = memStore(); let clock = 1000;
const call = (method, q = '', body) => syncHandler(new Request('https://x/api/sync' + q, { method, headers: { 'x-app-key': 'k', 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), { store, env, now: () => clock }).then(async r => ({ status: r.status, j: await r.json() }));
assert.equal((await syncHandler(new Request('https://x/api/sync'), { store, env })).status, 401);
assert.equal((await call('GET', '?count=1')).j.count, 0);
clock = 2000; assert.equal((await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: { id: 'a', name: 'Ann' }, at: 10 }, { s: 'jobs', id: 'j', rec: { id: 'j' }, at: 10 }, { s: 'bad', id: 'x', rec: {}, at: 1 }] })).j.applied, 2);
assert.equal((await call('GET', '?count=1')).j.count, 2);
clock = 3000; await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: { id: 'a', name: 'Old' }, at: 5 }] });
let g = await call('GET', '?since=0'); assert.equal(g.j.changes.find(c => c.id === 'a').rec.name, 'Ann');
clock = 4000; await call('POST', '', { changes: [{ s: 'customers', id: 'a', rec: null, at: 20 }] });
g = await call('GET', '?since=2500'); assert.deepEqual(g.j.changes, [{ s: 'customers', id: 'a', rec: null, at: 20 }]);
assert.equal((await call('GET', '?count=1')).j.count, 1);
// conflict retry: a racing write between read and write
const s2 = memStore(); let raced = false; const orig = s2.setJSON.bind(s2);
s2.setJSON = async (k, val, o) => { if (!raced) { raced = true; await orig(k, { items: { z: { rec: { id: 'z' }, at: 1, srv: 1 } } }); } return orig(k, val, o); };
const r = await syncHandler(new Request('https://x/api/sync', { method: 'POST', headers: { 'x-app-key': 'k' }, body: JSON.stringify({ changes: [{ s: 'jobs', id: 'q', rec: { id: 'q' }, at: 5 }] }) }), { store: s2, env });
assert.equal((await r.json()).applied, 1);
const after = await s2.getWithMetadata('db/jobs'); assert.ok(after.data.items.z && after.data.items.q, 'kept the racing write and ours');
console.log('sync server tests passed');
