import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../js/engine/circuit.js';
import { MISSIONS } from '../js/lessons/missions.js';
import { EXAMPLES } from '../js/lessons/examples.js';
import { PARTS } from '../js/parts/index.js';
import { GATES } from '../js/parts/gate.js';
import { Store } from '../js/editor/store.js';
import tr from '../lang/tr.js';
import en from '../lang/en.js';

const W = (id, a, b) => ({ id, a, b });
const swap = (doc, id, props) => Object.assign(doc.parts.find((p) => p.id === id).props, props);
const add = (doc, id, type, y, props) => doc.parts.push({ id, type, x: 900, y, rot: 0, props });
const passes = (m, doc) => m.check(doc, analyze(doc));

const SOLUTIONS = {
  light: (d) => d.wires.push(W('a', ['b', 0], ['x', 0]), W('c', ['x', 1], ['b', 1])),
  control(d) {
    add(d, 's', 'switch', 0, { closed: false });
    d.wires[0].b = ['s', 0];
    d.wires.push(W('a', ['s', 1], ['x', 0]));
  },
  safeLed(d) {
    add(d, 'r', 'resistor', 0, { r: 470 });
    d.wires.push(W('a', ['b', 0], ['r', 0]), W('c', ['r', 1], ['l', 0]), W('e', ['l', 1], ['b', 1]));
  },
  tenMilliamps: (d) => swap(d, 'r', { r: 700 }),
  bothBright: (d) => { d.wires[1] = W('w2', ['x', 1], ['b', 1]); d.wires.push(W('a', ['b', 0], ['y', 0])); },
  separate(d) {
    add(d, 's', 'switch', 0, { closed: false });
    add(d, 't', 'switch', 100, { closed: false });
    d.wires.push(W('a', ['b', 0], ['s', 0]), W('c', ['b', 0], ['t', 0]), W('e', ['s', 1], ['r', 0]), W('f', ['t', 1], ['q', 0]));
  },
  twoKeys: (d) => d.wires.push(W('a', ['s', 1], ['g', 0]), W('c', ['t', 1], ['g', 4])),
  stairs: (d) => swap(d, 'g', { kind: 'xor' }),
  reverse: (d) => { const s = new Store(); s.doc = d; s.flip('m'); },
};

for (const m of MISSIONS) {
  test(`mission ${m.key} starts unsolved and is solvable`, () => {
    const doc = structuredClone(m.doc);
    assert.equal(passes(m, doc), false);
    SOLUTIONS[m.key](doc);
    assert.equal(passes(m, doc), true);
  });
}

test('mission checks reject near misses', () => {
  const get = (k) => MISSIONS.find((m) => m.key === k);
  const led = structuredClone(get('safeLed').doc);
  led.wires.push(W('a', ['b', 0], ['l', 0]), W('c', ['l', 1], ['b', 1]));
  assert.equal(passes(get('safeLed'), led), false);
  // A switch lying beside the circuit controls nothing.
  const loose = structuredClone(get('control').doc);
  add(loose, 's', 'switch', 0, { closed: false });
  assert.equal(passes(get('control'), loose), false);
});

test('swapping ends fixes the reversed LED without moving its wires', () => {
  const store = new Store();
  store.doc = structuredClone(EXAMPLES.find((e) => e.key === 'reversed').doc);
  store.flip('l');
  assert.deepEqual(store.result.tips.map((t) => t.code), ['works']);
  assert.ok(store.result.parts.get('l').i > 0.01);
  store.undo();
  assert.deepEqual(store.result.tips.map((t) => t.code), ['ledReversed']);
});

test('a held button is never stored in history', () => {
  const store = new Store();
  const id = store.addPart('button', 0, 0);
  store.press(id, true);
  store.rotate(id);
  store.undo();
  assert.equal(store.part(id).props.closed, false);
});

test('both languages have the same texts and cover every part and lesson', () => {
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort());
  const needed = [
    ...Object.keys(PARTS).flatMap((k) => [`part.${k}`, `about.${k}`]),
    ...Object.entries(PARTS).filter(([, p]) => p.stress).map(([k]) => `tip.burned.${k}`),
    ...Object.entries(PARTS).filter(([, p]) => p.controls.length).map(([k]) => `prop.${k}`),
    ...EXAMPLES.flatMap(({ key }) => [`example.${key}`, `example.${key}.text`]),
    ...EXAMPLES.flatMap(({ key, named = [] }) => named.map((id) => `example.${key}.${id}`)),
    ...Object.keys(GATES).map((k) => `gate.${k}`),
    ...MISSIONS.flatMap(({ key }) => ['', '.goal', '.hint', '.done'].map((s) => `mission.${key}${s}`)),
  ];
  assert.deepEqual(needed.filter((k) => !tr[k]), []);
});
