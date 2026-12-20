// Schedule time grid: overlapping items sit side by side, separate ones get the full width.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const start = html.indexOf('function scLayout('), end = html.indexOf('// Everything on one day');
const scLayout = new Function(html.slice(start, end) + '; return scLayout;')();

const r = scLayout([{ id: 'a', s: 480, e: 660 }, { id: 'b', s: 540, e: 600 }, { id: 'c', s: 600, e: 720 }, { id: 'd', s: 780, e: 900 }]);
const by = Object.fromEntries(r.map(x => [x.id, x]));
assert.equal(by.a.cols, 2); assert.equal(by.b.cols, 2); assert.equal(by.c.cols, 2);
assert.equal(by.a.col, 0); assert.equal(by.b.col, 1); assert.equal(by.c.col, 1); // c reuses b's column once b ends
assert.equal(by.d.cols, 1); assert.equal(by.d.col, 0);
assert.deepEqual(scLayout([]), []);
console.log('schedule layout ok');
