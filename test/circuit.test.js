import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../js/engine/circuit.js';
import { bands } from '../js/parts/resistor.js';
import { EXAMPLES } from '../js/lessons/examples.js';

const near = (actual, expected, tolerance = 0.02) =>
  assert.ok(Math.abs(actual - expected) <= Math.abs(expected) * tolerance + 1e-9, `${actual} != ${expected}`);
const load = (key) => structuredClone(EXAMPLES.find((e) => e.key === key).doc);
const codes = (r) => r.tips.map((t) => t.code);
const P = (id, type, props, y) => ({ id, type, x: 0, y, rot: 0, props });
const W = (id, a, b) => ({ id, a, b });
/** Battery with parts connected across it in parallel. */
const across = (v, ...parts) => ({
  parts: [P('b', 'battery', { v }, 0), ...parts],
  wires: parts.flatMap((p) => [W(p.id + 1, ['b', 0], [p.id, 0]), W(p.id + 2, [p.id, 1], ['b', 1])]),
});

test("Ohm's law and wire currents", () => {
  const r = analyze(across(9, P('r', 'resistor', { r: 1000 }, 100)));
  near(r.parts.get('r').i, 0.009);
  near(r.parts.get('r').v, 9);
  near(r.wires.get('r1').i, 0.009);
  near(r.wires.get('r2').i, 0.009);
});

test('parallel branches add up', () => {
  const r = analyze(across(9, P('r', 'resistor', { r: 1000 }, 100), P('q', 'resistor', { r: 470 }, 200)));
  near(r.parts.get('b').i, r.parts.get('r').i + r.parts.get('q').i, 1e-6);
});

test('series bulbs share the voltage, parallel bulbs do not', () => {
  near(analyze(load('series')).parts.get('x').v, 3);
  near(analyze(load('parallel')).parts.get('x').v, 6);
});

test('LED with a resistor lights only when the switch is closed', () => {
  const doc = load('firstLed');
  let r = analyze(doc);
  assert.ok(Math.abs(r.parts.get('l').i) < 1e-6);
  near(r.parts.get('s').v, 9);
  assert.deepEqual(codes(r), ['switchOpen']);
  doc.parts.find((p) => p.id === 's').props.closed = true;
  r = analyze(doc);
  near(r.parts.get('l').i, (9 - 2) / 475, 0.03);
  assert.deepEqual(codes(r), ['works']);
});

test('LED without a resistor burns and stays open', () => {
  const doc = load('noResistor');
  doc.parts.find((p) => p.id === 's').props.closed = true;
  const r = analyze(doc);
  assert.deepEqual(r.burnedNow, ['l']);
  assert.equal(r.parts.get('l').i, 0);
  assert.deepEqual(codes(r), ['burned.led']);
});

test('reversed LED blocks', () => {
  const r = analyze(load('reversed'));
  assert.ok(Math.abs(r.parts.get('l').i) < 1e-6);
  assert.deepEqual(codes(r), ['ledReversed']);
});

test('blue LED does not light from 1.5 V', () => {
  assert.deepEqual(codes(analyze(across(1.5, P('l', 'led', { color: 'blue' }, 100)))), ['ledLowVoltage']);
});

test('short circuit is finite and reported', () => {
  const doc = across(9);
  doc.wires.push(W('x', ['b', 0], ['b', 1]));
  const r = analyze(doc);
  assert.ok(r.converged && Number.isFinite(r.parts.get('b').i));
  assert.deepEqual(codes(r), ['short']);
});

test('touching terminals connect without a wire', () => {
  const doc = {
    parts: [{ ...P('b', 'battery', { v: 9 }, 0) }, { ...P('r', 'resistor', { r: 1000 }, 0), x: 120 }],
    wires: [W('w', ['b', 0], ['r', 1])],
  };
  near(Math.abs(analyze(doc).parts.get('r').i), 0.009);
});

test('separate and unconnected parts do not break the solver', () => {
  const doc = across(9, P('r', 'resistor', { r: 1000 }, 100));
  doc.parts.push(P('l', 'led', { color: 'white' }, 300), P('s', 'switch', { closed: false }, 400));
  const r = analyze(doc);
  assert.ok(r.converged);
  assert.equal(r.parts.get('s').v, null);
  near(r.parts.get('r').i, 0.009);
});

test('many LEDs in series and parallel converge', () => {
  const parts = [P('b', 'battery', { v: 12 }, 0)];
  const wires = [];
  for (let row = 0; row < 8; row++) {
    let prev = ['b', 0];
    ['resistor', 'led', 'led', 'led'].forEach((type, k) => {
      const id = `${row}-${k}`;
      parts.push({ ...P(id, type, type === 'led' ? { color: 'red' } : { r: 470 }, 100 + row * 60), x: k * 200 });
      wires.push(W(`w${id}`, prev, [id, 0]));
      prev = [id, 1];
    });
    wires.push(W(`e${row}`, prev, ['b', 1]));
  }
  const r = analyze({ parts, wires });
  assert.ok(r.converged);
  near(r.parts.get('b').i, 8 * r.parts.get('3-1').i, 0.01);
});

test('resistor colour bands', () => {
  assert.deepEqual(bands(330), ['orange', 'orange', 'brown', 'gold']);
  assert.deepEqual(bands(1000), ['brown', 'black', 'red', 'gold']);
  assert.deepEqual(bands(4.7), ['yellow', 'violet', 'gold', 'gold']);
  assert.deepEqual(bands(1), ['brown', 'black', 'gold', 'gold']);
  assert.deepEqual(bands(10e6), ['brown', 'black', 'blue', 'gold']);
  assert.deepEqual(bands(999), ['brown', 'black', 'red', 'gold']);
});
