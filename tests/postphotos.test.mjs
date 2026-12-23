// Choosing which photos go in each post at close-out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const grab = (from, to) => { const a = html.indexOf(from), b = html.indexOf(to, a); assert.ok(a >= 0 && b > a, 'snippet ' + from); return html.slice(a, b); };
const src = grab('const isVideo', 'async function addMedia') + grab('function latestAfter', '\n') + grab('const PLATFORMS', '// Title for the website')
  + grab('function pairsOf', 'async function renderClose').replace(/function choosePhotosSheet[\s\S]*$/, '');
const { shotChoices, postShots, pairsOf } = new Function(src + '; return { shotChoices, postShots, pairsOf };')();

const m = (id, kind, n, extra = {}) => ({ id, kind, n, blob: {}, mime: 'image/jpeg', createdAt: n || 0, label: '', ...extra });
const all = [m('b1', 'before', 1, { label: 'Seats' }), m('a1', 'after', 0, { pairId: 'b1' }), m('b2', 'before', 2), m('a2', 'after', 0, { pairId: 'b2' }), m('b3', 'before', 3), m('mk', 'marketing', 1), m('ck', 'checklist', 1)];
const pairs = pairsOf(all), shots = shotChoices(all);
const ctx = { shots, picked: pairs, hero: pairs[1], mkts: all.filter(x => x.kind === 'marketing') };
const keys = (job, key, c = ctx) => postShots(job, key, c).map(s => s.key);

test('every pair and single photo can be picked, but never the signed checklist', () => {
  assert.deepEqual(shots.map(s => s.key), ['p:b1', 'p:b2', 's:mk', 's:a1', 's:a2', 's:b1', 's:b2', 's:b3']);
  assert.equal(shots.find(s => s.key === 's:a1').name, 'Seats');
});

test('posts keep the automatic photos until some are chosen', () => {
  assert.deepEqual(keys({}, 'website'), ['p:b1', 'p:b2', 's:mk']);
  assert.deepEqual(keys({}, 'instagram'), ['p:b1', 'p:b2']);
  assert.deepEqual(keys({}, 'google'), ['p:b2']);
  assert.deepEqual(keys({}, 'story'), ['s:mk']);
  assert.deepEqual(keys({}, 'nextdoor'), ['s:mk', 'p:b2']);
  assert.deepEqual(keys({ photoPick: { story: 'pairs', nextdoor: 'pairs' } }, 'story'), ['p:b2']);
  assert.deepEqual(keys({}, 'google', { ...ctx, picked: [], hero: undefined }), []);
});

test('chosen photos apply to that post only, in the order picked, and skip deleted ones', () => {
  const job = { postShots: { google: ['s:a2', 's:gone', 'p:b1'], story: ['s:gone'] } };
  assert.deepEqual(keys(job, 'google'), ['s:a2', 'p:b1']);
  assert.deepEqual(keys(job, 'instagram'), ['p:b1', 'p:b2']);
  assert.deepEqual(keys(job, 'story'), ['s:mk']);
});

test('photos fill the platform shape, but never zoom in far enough to cut off the car', () => {
  const { fitBox, pairLayout, SIZES } = new Function(grab('const SIZES = {', 'function drawFit') + grab('const PAIR_GAP', 'const composeCache') + '; return { fitBox, pairLayout, SIZES };')();
  assert.equal(fitBox(1200, 1500, 1080, 1350, 1.2).full, true);
  const tall = fitBox(900, 1200, ...SIZES.google, 1.2); // portrait photo in Google's wide shape
  assert.equal(tall.full, false);
  assert.ok(Math.abs(tall.dh - 1080) < 1e-6 && Math.abs(tall.dw - 810) < 1e-6);
  const portrait = { width: 900, height: 1200 }, wide = { width: 1200, height: 900 };
  assert.equal(pairLayout(...SIZES.google, portrait, portrait), 'side');
  assert.equal(pairLayout(...SIZES.post, wide, wide), 'stack');
  assert.equal(pairLayout(...SIZES.story, portrait, portrait), 'stack');
});
