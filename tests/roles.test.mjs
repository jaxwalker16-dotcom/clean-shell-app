// Roles page: every role has a group, tasks land on the right role, repeating tasks come back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const src = grab('const ROLE_GROUPS', 'const roleOptions');
const { ROLES, ROLE_PAGES, ROLE_GROUPS, taskRole, nextRepeat, TD_REPEAT, clientRole } = new Function('clientTag', src + '; return { ROLES, ROLE_PAGES, ROLE_GROUPS, taskRole, nextRepeat, TD_REPEAT, clientRole };')((c) => c.tag);

test('every role has a known group and icon, and the pages without a tab stay linked', () => {
  const routes = html.slice(html.indexOf('async function render() {'), html.indexOf('function driveBannerHtml')), icons = grab('const ICONS', 'const I = n');
  assert.equal(ROLES.length, 15); assert.equal(new Set(ROLES.map(r => r.k)).size, 15);
  for (const r of ROLES) { assert.ok(ROLE_GROUPS.some(([g]) => g === r.g), r.k); assert.match(icons, new RegExp(`\\n  ${r.ic}:`)); assert.ok(r.does.length); }
  for (const [ic, , h] of ROLE_PAGES) { assert.match(icons, new RegExp(`\\n  ${ic}:`)); assert.ok(routes.includes(`h === '${h}'`), h); }
  for (const h of ['#/products', '#/processes', '#/leads', '#/scout', '#/network', '#/offers', '#/past', '#/money', '#/expenses', '#/reports']) assert.ok(ROLE_PAGES.some(p => p[2] === h), h);
});

test('a role\'s tasks split by deadline, with the week ending Saturday', () => {
  const by = new Function('tdKeys', 'dayKey', 'inOrder', grab('function byDeadline', 'async function renderRole(') + '; return byDeadline;')(() => ({ today: '2027-01-06' }), d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, l => l);
  const g = by([{ date: '2027-01-05' }, { date: '2027-01-06' }, { date: '2027-01-09' }, { date: '2027-01-10' }, { date: '' }]);
  assert.deepEqual([g.late.length, g.week.length, g.later.length, g.none.length], [1, 2, 1, 1]);
});

test('the product list starts fresh, and an old one shows again only when brought back', () => {
  const { isOldProduct, guessSection, PROD_TABS } = new Function('Settings', grab('const PROD_TABS', 'const liveProducts') + grab('function guessSection', 'function guessFromUrl') + '; return { isOldProduct, guessSection, PROD_TABS };')({ get: () => ({}) });
  assert.ok(isOldProduct({})); assert.ok(isOldProduct({ createdAt: Date.UTC(2026, 11, 30) })); assert.ok(!isOldProduct({ createdAt: Date.UTC(2026, 11, 30), keep: true })); assert.ok(!isOldProduct({ createdAt: Date.UTC(2027, 0, 2) }));
  for (const [n, t] of [['Brake dust wheel cleaner', 'Wheels & tires'], ['Foam car wash soap', 'Paint wash'], ['Iron remover', 'Paint decon'], ['Finishing polish', 'Paint polish'], ['Microfiber drying towel', 'Towels & mitts'], ['Wheel brush', 'Pads & brushes'], ['Mystery', 'Other']]) { assert.equal(guessSection(n), t); assert.ok(PROD_TABS.includes(t)); }
});

test('tasks land on the role that handles them', () => {
  assert.equal(taskRole({ src: 'mine', role: 'design' }), 'design'); assert.equal(taskRole({ src: 'mine' }), 'newclients'); assert.equal(taskRole({ src: 'mine', role: 'gone' }), 'newclients');
  assert.equal(taskRole({ src: 'lead' }), 'newclients'); assert.equal(taskRole({ src: 'scout' }), 'newclients'); assert.equal(taskRole({ src: 'text' }), 'clientcare'); assert.equal(taskRole({ src: 'money' }), 'finances'); assert.equal(taskRole({ src: 'job' }), 'content');
});

test('a repeating task comes back after today, on the same day of the month where it can', () => {
  assert.equal(nextRepeat('2027-01-01', 'week', '2027-01-01'), '2027-01-08');
  assert.equal(nextRepeat('2026-11-02', 'week', '2027-01-01'), '2027-01-04');
  assert.equal(nextRepeat('2027-01-31', 'month', '2027-01-31'), '2027-02-28');
  assert.equal(nextRepeat('', 'quarter', '2027-01-15'), '2027-04-15');
  assert.equal(nextRepeat('2027-06-10', 'month', '2027-01-01'), '2027-07-10');
  assert.equal(nextRepeat('2027-01-01', '', '2027-01-01'), '');
});

test('clients move between New Clients and Client Care', () => {
  assert.equal(clientRole({ tag: 'lead' }, []), 'newclients'); assert.equal(clientRole({ tag: 'past' }, []), 'newclients');
  assert.equal(clientRole({ tag: 'active' }, []), 'clientcare'); assert.equal(clientRole({ tag: 'past', membership: { active: true } }, []), 'clientcare'); assert.equal(clientRole({ tag: 'lost' }, []), '');
});

test('a product shows its own photo, or the synced small copy on other devices', () => {
  const img = new Function('blobUrl', grab('const productImg', 'const ProductPics') + '; return productImg;')(() => 'blob:x');
  assert.equal(img({ id: 'a', photo: {}, pic: 'data:image/jpeg;base64,AA==' }), 'blob:x'); assert.equal(img({ id: 'a', pic: 'data:image/jpeg;base64,AA==' }), 'data:image/jpeg;base64,AA==');
  assert.equal(img({ id: 'a' }), ''); assert.equal(img({ id: 'a', pic: 'https://x/"onload' }), '');
});
