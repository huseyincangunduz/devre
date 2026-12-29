import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import { decode, encode } from '../js/editor/share.js';
import { normalize } from '../js/editor/document.js';
import { analyze } from '../js/engine/circuit.js';
import { EXAMPLES } from '../js/lessons/examples.js';
import { PARTS } from '../js/parts/index.js';

const plain = (data) => `#d=b${Buffer.from(JSON.stringify(data)).toString('base64url')}`;
/** Ids are renumbered, so compare by position in the list. */
const shape = (doc) => ({
  parts: doc.parts.map(({ id, ...p }) => p),
  wires: doc.wires.map((w) => [w.a, w.b].map(([id, t]) => [doc.parts.findIndex((p) => p.id === id), t]).concat(w.color)),
});

test('circuits survive the round trip', async () => {
  const all = Object.keys(PARTS).map((type, k) => ({ id: `p${k}`, type, x: k * 200, y: -40, rot: PARTS[type].note ? 0 : k % 4, props: { ...PARTS[type].defaults } }));
  all.find((p) => p.type === 'led').props = { color: 'blue', burned: true };
  for (const doc of [...EXAMPLES.map((e) => e.doc), { parts: all, wires: [] }]) {
    const link = await encode(doc);
    assert.match(link, /^#d=a[\w-]+$/);
    assert.deepEqual(shape(await decode(link)), shape(doc));
  }
});

// Links already handed out must open forever. Do not update this string.
const PUBLISHED = '#d=aJc1BCsMgFIThu8x6AmpTSr2KuEiaRylILS-2IYh3D7Hb-Qb-ig98CJinUkR30PBKw4of_L1FBqisr7VkBYeRw6Wjwo830znJAnZwrHjklBUeu6SUN7QYie0MGBpaGkJlQWSwtHS0RNbp_ZRzcvyfMKevIMZ2AA';
test('published links keep working', async () => {
  assert.deepEqual(shape(await decode(PUBLISHED)), shape(EXAMPLES.find((e) => e.key === 'reversed').doc));
});

test('plain format opens and works', async () => {
  const doc = await decode(plain({
    p: [['battery', 0, 5, 0, { v: 9 }], ['resistor', 0, -3, 0, { r: 470 }]],
    w: [[0, 0, 1, 0, 'red'], [1, 1, 0, 1, 'blue']],
  }));
  assert.ok(analyze(doc).parts.get('n2').i > 0.018);
});

test('markup and unknown values never reach the document', async () => {
  const evil = '<img src=x onerror=alert(1)>';
  const doc = await decode(plain({
    p: [['rheostat', 0, 0, evil, { r: evil, extra: evil }], ['led', 9, 0, 0, { color: evil, burned: evil }],
      ['battery', 20, 0, 0, { v: 1e9 }], ['led', 30, 0, 0, { color: '__proto__' }]],
    w: [[0, 0, 1, 0, evil]],
  }));
  assert.ok(!JSON.stringify(doc).includes('<'));
  assert.deepEqual(doc.parts.map((p) => p.props), [{ r: 500 }, { color: 'red' }, { v: 48 }, { color: 'red' }]);
  assert.equal(doc.wires[0].color, 'orange');
  assert.equal(normalize({ parts: [{ id: evil, type: 'led', x: 0, y: 0 }], wires: [] }), null);
});

test('names and notes are shared, trimmed and kept as plain text', async () => {
  const text = '<b>Zil</b>\n\u202eters ' + 'x'.repeat(300);
  const parts = [['button', { closed: false, name: 'Kapı zili 🔔' }], ['label', { name: 'Önce bunu kapat\nsonra izle' }]]
    .map(([type, props], k) => ({ id: `p${k}`, type, x: k * 200, y: 0, rot: 0, props }));
  const back = await decode(await encode({ parts, wires: [] }));
  assert.deepEqual(back.parts.map((p) => p.props), parts.map((p) => p.props));
  const hostile = await decode(plain({ p: [['led', 0, 0, 0, { name: text }], ['label', 9, 0, 1, { name: text }], ['bulb', 20, 0, 0, { name: { a: 1 } }]], w: [] }));
  const [led, note, bulb] = hostile.parts;
  assert.ok(led.props.name.length <= 24 && !/[\n\u202e]/.test(led.props.name));
  assert.ok(note.props.name.length <= 120 && note.props.name.includes('\n') && note.rot === 0);
  assert.equal(bulb.props.name, undefined);
  // Names must never reach the markup that parts draw themselves with.
  const fmt = { value: String };
  for (const p of hostile.parts) assert.ok(!PARTS[p.type].draw(p.props, fmt).includes('Zil'));
});

test('damaged links are rejected', async () => {
  const good = await encode(EXAMPLES[0].doc);
  const bomb = `#d=a${deflateRawSync(Buffer.alloc(20_000_000, ' ')).toString('base64url')}`;
  const bad = [good.slice(0, -20), '#d=', '#d=a', '#d=z123', '#d=a%%%', bomb.slice(0, 39_000), bomb,
    plain(null), plain({}), plain({ p: [], w: [[0, 0, 0, 0]] }), plain({ p: [['constructor', 0, 0, 0]], w: [] }),
    plain({ p: [['led', 'x', 0, 0]], w: [] }), plain({ p: [['led', 0, 0, 0]], w: [[0, 0, 0, 7]] }),
    plain({ p: Array(201).fill(['led', 0, 0, 0]), w: [] })];
  for (const link of bad) assert.equal(await decode(link), null, link.slice(0, 40));
  const small = `#d=a${deflateRawSync(Buffer.alloc(150_000, ' ')).toString('base64url')}`;
  assert.equal(await decode(small), null);
});

test('oversized circuits are not turned into links', async () => {
  const parts = Array.from({ length: 201 }, (_, k) => ({ id: `n${k}`, type: 'bulb', x: 0, y: 0, rot: 0, props: {} }));
  assert.equal(await encode({ parts, wires: [] }), null);
});
