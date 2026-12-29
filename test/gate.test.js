import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../js/engine/circuit.js';
import { decode, encode } from '../js/editor/share.js';
import { Store } from '../js/editor/store.js';
import { EXAMPLES } from '../js/lessons/examples.js';

const P = (id, type, y, props) => ({ id, type, x: 0, y, rot: 0, props });
const W = (id, a, b) => ({ id, a, b, color: 'red' });
const [A, Q, PLUS, MINUS, B] = [0, 1, 2, 3, 4];
const powered = (kind, v = 9) => ({
  parts: [P('b', 'battery', 0, { v }), P('g', 'gate', 200, { kind })],
  wires: [W('p', ['b', 0], ['g', PLUS]), W('m', ['b', 1], ['g', MINUS])],
});
const codes = (r) => r.tips.map((t) => t.code);
const example = (key) => structuredClone(EXAMPLES.find((e) => e.key === key).doc);

const TRUTH = { and: '0001', or: '0111', xor: '0110', nand: '1110', nor: '1000' };
for (const [kind, expected] of Object.entries(TRUTH)) {
  test(`${kind.toUpperCase()} truth table`, () => {
    const actual = [0, 1, 2, 3].map((n) => {
      const doc = powered(kind);
      if (n & 2) doc.wires.push(W('a', ['b', 0], ['g', A]));
      if (n & 1) doc.wires.push(W('c', ['b', 0], ['g', B]));
      const { v } = analyze(doc).parts.get('g');
      assert.ok(v < 0.1 || v > 8.9, `${v}`);
      return Number(v > 4.5);
    }).join('');
    assert.equal(actual, expected);
  });
}

test('a chain of NOT gates alternates', () => {
  const doc = powered('not');
  for (let k = 1; k < 20; k++) {
    doc.parts.push(P(`g${k}`, 'gate', 200 + 200 * k, { kind: 'not' }));
    doc.wires.push(W(`p${k}`, ['b', 0], [`g${k}`, PLUS]), W(`m${k}`, ['b', 1], [`g${k}`, MINUS]),
      W(`q${k}`, [k === 1 ? 'g' : `g${k - 1}`, Q], [`g${k}`, A]));
  }
  const start = performance.now(), r = analyze(doc);
  assert.ok(performance.now() - start < 1000);
  assert.ok(!codes(r).includes('gateUnstable'));
  assert.deepEqual(doc.parts.slice(1).map((p) => p.props.out), Array.from({ length: 20 }, (_, k) => k % 2 === 0));
});

test('the latch remembers which button was pressed last', () => {
  const store = new Store();
  store.replace(example('latch'));
  const lit = () => store.result.parts.get('l').i > 0.005;
  const tap = (id) => { store.press(id, true); store.press(id, false); };
  assert.ok(!store.result.tips.some((t) => t.code === 'gateUnstable'));
  for (const [button, expected] of [['s', true], ['s', true], ['o', false], ['o', false], ['s', true]]) {
    tap(button);
    assert.equal(lit(), expected);
  }
});

test('a NOT gate feeding itself is reported, not looped forever', () => {
  const doc = powered('not');
  doc.wires.push(W('x', ['g', Q], ['g', A]));
  assert.ok(codes(analyze(doc)).includes('gateUnstable'));
});

test('power problems are explained', () => {
  assert.deepEqual(codes(analyze({ parts: [P('g', 'gate', 0, { kind: 'and' })], wires: [] })), ['gateNoPower']);
  assert.deepEqual(codes(analyze(powered('and', 1.5))), ['gateNoPower']);
  assert.deepEqual(codes(analyze(powered('and', 24))), ['burned.gate']);
  const doc = powered('and');
  doc.wires = [W('p', ['b', 0], ['g', MINUS]), W('m', ['b', 1], ['g', PLUS])];
  assert.deepEqual(codes(analyze(doc)), ['gateReversed']);
});

test('changing to NOT drops the wire on the second input only', () => {
  const store = new Store();
  store.replace(example('gate'));
  const before = store.doc.wires.length;
  store.edit(() => { store.part('g').props.kind = 'not'; });
  assert.equal(store.doc.wires.length, before - 1);
  store.undo();
  assert.equal(store.doc.wires.length, before);
});

test('links carry the gate type but not its worked-out output', async () => {
  const doc = example('gate');
  analyze(doc);
  const back = await decode(await encode(doc));
  assert.deepEqual(back.parts[1].props, { kind: 'or' });
  assert.equal(back.wires.length, doc.wires.length);
});
