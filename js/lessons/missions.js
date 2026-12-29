import { analyze } from '../engine/circuit.js';
import { PARTS } from '../parts/index.js';

const part = (id, type, x, y, props = {}) => ({ id, type, x, y, rot: 0, props });
const wire = (id, a, b, color = 'orange') => ({ id, a, b, color });

const ofType = (doc, type) => doc.parts.filter((p) => p.type === type);
const level = (p, r) => PARTS[p.type].light(p.props, r.parts.get(p.id)).level;
const intact = (doc) => doc.parts.every((p) => !p.props.burned);
const MAX_SWITCHES = 5;

/** Solves the circuit for every combination of its switches. */
function everySwitching(doc) {
  const switches = ofType(doc, 'switch').slice(0, MAX_SWITCHES);
  return Array.from({ length: 2 ** switches.length }, (_, bits) => {
    const copy = structuredClone(doc);
    switches.forEach(({ id }, k) => { copy.parts.find((p) => p.id === id).props.closed = Boolean(bits & (1 << k)); });
    const result = analyze(copy);
    return { doc: copy, result };
  });
}

/** Texts are `mission.<key>` with `.goal`, `.hint` and `.done`. */
export const MISSIONS = [
  {
    key: 'light',
    doc: { parts: [part('b', 'battery', 0, 100, { v: 6 }), part('x', 'bulb', 0, -60)], wires: [] },
    check: (doc, r) => intact(doc) && ofType(doc, 'bulb').some((p) => level(p, r) > 0.8),
  },
  {
    key: 'control',
    doc: {
      parts: [part('b', 'battery', 0, 100, { v: 6 }), part('x', 'bulb', 100, -60)],
      wires: [wire('w1', ['b', 0], ['x', 0], 'red'), wire('w2', ['x', 1], ['b', 1], 'blue')],
    },
    check(doc) {
      if (!intact(doc) || !ofType(doc, 'switch').length) return false;
      const states = everySwitching(doc);
      const noShort = states.every((s) => s.result.tips.every((t) => t.code !== 'short'));
      return noShort && ofType(doc, 'bulb').some(({ id }) => {
        const lit = states.map((s) => level(s.doc.parts.find((p) => p.id === id), s.result) > 0.5);
        return lit.includes(true) && lit.includes(false);
      });
    },
  },
  {
    key: 'safeLed',
    doc: { parts: [part('b', 'battery', 0, 100, { v: 9 }), part('l', 'led', 100, -60, { color: 'red' })], wires: [] },
    check: (doc, r) => intact(doc) && ofType(doc, 'battery').some((p) => p.props.v >= 9)
      && ofType(doc, 'led').some((p) => { const { i } = r.parts.get(p.id); return i > 0.005 && i < 0.025; }),
  },
  {
    key: 'tenMilliamps',
    doc: {
      parts: [part('b', 'battery', 0, 100, { v: 9 }), part('r', 'rheostat', -80, -60, { r: 400 }), part('l', 'led', 80, -60, { color: 'green' })],
      wires: [wire('w1', ['b', 0], ['r', 0], 'red'), wire('w2', ['r', 1], ['l', 0]), wire('w3', ['l', 1], ['b', 1], 'blue')],
    },
    check: (doc, r) => intact(doc) && ofType(doc, 'led').some((p) => Math.abs(r.parts.get(p.id).i - 0.01) <= 0.0005),
  },
  {
    key: 'bothBright',
    doc: {
      parts: [part('b', 'battery', 0, 140, { v: 6 }), part('x', 'bulb', -80, -20), part('y', 'bulb', 80, -20)],
      wires: [wire('w1', ['b', 0], ['x', 0], 'red'), wire('w2', ['x', 1], ['y', 0]), wire('w3', ['y', 1], ['b', 1], 'blue')],
    },
    check: (doc, r) => intact(doc)
      && doc.parts.every((p) => !PARTS[p.type].source || p.props.v <= 6)
      && ofType(doc, 'bulb').filter((p) => level(p, r) > 0.8).length >= 2,
  },
  {
    key: 'separate',
    doc: {
      parts: [
        part('b', 'battery', 0, 160, { v: 9 }),
        part('r', 'resistor', 0, 20, { r: 470 }), part('l', 'led', 160, 20, { color: 'red' }),
        part('q', 'resistor', 0, -100, { r: 470 }), part('m', 'led', 160, -100, { color: 'green' }),
      ],
      wires: [
        wire('w1', ['r', 1], ['l', 0]), wire('w2', ['q', 1], ['m', 0]),
        wire('w3', ['l', 1], ['b', 1], 'blue'), wire('w4', ['m', 1], ['l', 1], 'blue'),
      ],
    },
    check(doc) {
      if (!intact(doc)) return false;
      const leds = ofType(doc, 'led').map((p) => p.id);
      const patterns = everySwitching(doc).map((s) =>
        leds.filter((id) => level(s.doc.parts.find((p) => p.id === id), s.result) > 0.3));
      const alone = new Set(patterns.filter((on) => on.length === 1).map(([id]) => id));
      return alone.size >= 2;
    },
  },
  {
    key: 'reverse',
    doc: {
      parts: [part('b', 'battery', 0, 100, { v: 6 }), part('m', 'motor', 0, -60)],
      wires: [wire('w1', ['b', 0], ['m', 0], 'red'), wire('w2', ['m', 1], ['b', 1], 'blue')],
    },
    check: (doc, r) => intact(doc) && ofType(doc, 'motor').some((p) => PARTS.motor.spin(p.props, r.parts.get(p.id)) < 0),
  },
];
