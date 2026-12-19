// Restore: a full backup puts records back; an add-on file can also patch fields and add to-dos without replacing anything.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('const BK_STORES'), end = html.indexOf('function backupCardHtml');
const make = () => {
  const db = { jobs: new Map(), customers: new Map(), media: new Map(), expenses: new Map(), products: new Map(), network: new Map() };
  const DB = { put: async (s, v) => db[s].set(v.id, structuredClone(v)), get: async (s, k) => db[s].get(k), all: async s => [...db[s].values()] };
  let todos = [{ id: 't1', text: 'Mine', date: '', done: false, at: 1 }];
  const Todos = { get: () => todos.slice(), set: t => { todos = t; } };
  const store = {}, localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  const { restoreBackup } = new Function('DB', 'Todos', 'localStorage', 'FileReader', html.slice(start, end) + '; return { restoreBackup };')(DB, Todos, localStorage, class {});
  return { db, DB, todos: () => todos, store, restoreBackup };
};
const file = o => ({ text: async () => JSON.stringify({ app: 'cleanshell', v: 1, stores: {}, ...o }) });

test('add-on file adds jobs, patches client fields and adds to-dos', async () => {
  const x = make();
  await x.DB.put('customers', { id: 'c1', name: 'Barry', phone: '555', interval: 0 });
  const n = await x.restoreBackup(file({
    stores: { jobs: [{ id: 'j1', customerId: 'c1', date: '2027-01-25' }] },
    patch: { customers: [{ id: 'c1', interval: 13, intervalSince: 5 }, { id: 'missing', interval: 13 }] },
    todosAdd: [{ id: 't2', text: 'Send quotes', date: '2027-01-05', done: false, at: 2 }, { id: 't1', text: 'dupe' }],
  }));
  assert.equal(n, 3);
  assert.deepEqual(x.db.customers.get('c1'), { id: 'c1', name: 'Barry', phone: '555', interval: 13, intervalSince: 5 });
  assert.equal(x.db.customers.has('missing'), false);
  assert.equal(x.db.jobs.get('j1').date, '2027-01-25');
  assert.deepEqual(x.todos().map(t => t.text), ['Mine', 'Send quotes']);
  assert.deepEqual(x.store, {});
});

test('rejects files that are not Clean Shell backups', async () => {
  await assert.rejects(make().restoreBackup({ text: async () => '{"app":"other"}' }));
});
