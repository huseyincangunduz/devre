const PULL_DOWN_OHMS = 100e3;
const OUTPUT_OHMS = 50;
const MIN_SUPPLY = 2;
const MAX_SUPPLY = 15;
const BURN_SUPPLY = 18;

export const GATES = {
  and: (a, b) => a && b,
  or: (a, b) => a || b,
  xor: (a, b) => a !== b,
  not: (a) => !a,
  nand: (a, b) => !(a && b),
  nor: (a, b) => !(a || b),
};

const A = 0, Q = 1, PLUS = 2, MINUS = 3, B = 4;
/** B comes last so that NOT, which lacks it, keeps the other indexes. */
const pins = (inputY) => [
  { x: -60, y: inputY, sign: 'A' }, { x: 60, y: 0, sign: 'Q' },
  { x: 0, y: -40, sign: '+' }, { x: 0, y: 40, sign: '−' },
];
const TWO_INPUTS = [...pins(-20), { x: -60, y: 20, sign: 'B' }];
const ONE_INPUT = pins(0);

const OR_BODY = 'M-34-24H-14C10-24 22-10 28 0C22 10 10 24-14 24H-34C-24 8-24-8-34-24z';
const AND_BODY = 'M-32-24H4a24 24 0 0 1 0 48H-32z';
const BODIES = { and: AND_BODY, nand: AND_BODY, or: OR_BODY, nor: OR_BODY, xor: OR_BODY, not: 'M-30-24L26 0L-30 24z' };

/**
 * Logic gate powered from its own + and − terminals, like a real chip.
 * `props.out` is worked out by the solver: true, false, or null without power.
 * It is kept between solves, which is what lets two gates remember a bit.
 */
export const gate = {
  terminals: TWO_INPUTS,
  terminalsFor: ({ kind }) => (kind === 'not' ? ONE_INPUT : TWO_INPUTS),
  box: { x: -36, y: -28, w: 72, h: 56 },
  defaults: { kind: 'and' },
  controls: [{ prop: 'kind', kind: 'choice', values: Object.keys(GATES) }],
  hideReading: true,
  elements({ kind, out, burned }, n) {
    // The first element carries the output current. Unconnected inputs read 0.
    const drive = burned || typeof out !== 'boolean' ? []
      : [out ? { kind: 'R', a: n[PLUS], b: n[Q], r: OUTPUT_OHMS } : { kind: 'R', a: n[Q], b: n[MINUS], r: OUTPUT_OHMS }];
    const inputs = kind === 'not' ? [A] : [A, B];
    return [...drive, ...inputs.map((k) => ({ kind: 'R', a: n[k], b: n[MINUS], r: PULL_DOWN_OHMS }))];
  },
  /** `volts(a, b)` is the voltage between two terminals, null if unrelated. */
  measure({ kind, burned, out }, volts, firstAmps) {
    const supply = volts(PLUS, MINUS) ?? 0;
    const powered = !burned && supply >= MIN_SUPPLY;
    const inputs = (kind === 'not' ? [A] : [A, B]).map((k) => volts(k, MINUS) > supply / 2 && powered);
    const driven = typeof out === 'boolean';
    return {
      supply, inputs, next: powered ? GATES[kind](...inputs) : null,
      v: driven ? volts(Q, MINUS) : 0, i: driven ? firstAmps : 0, p: 0,
    };
  },
  stress: ({ burned }, { supply }) => (burned ? 0 : supply / BURN_SUPPLY),
  tips(_, { supply }) {
    if (supply < -0.5) return [['warn', 'gateReversed']];
    if (supply < MIN_SUPPLY) return [['warn', 'gateNoPower']];
    return supply > MAX_SUPPLY ? [['warn', 'gateTooMuch']] : [];
  },
  draw({ kind, out, burned }) {
    const fill = burned ? '#4a4541' : out ? '#ffd25e' : '#e6e8e4';
    const inverted = ['not', 'nand', 'nor'].includes(kind);
    const inputs = kind === 'not' ? 'M-60 0H-26' : 'M-60-20H-26M-60 20H-26';
    return `<path class="lead" d="${inputs}M26 0H60M0-40V0M0 40V0"/>
      <path d="${BODIES[kind]}" fill="${fill}" stroke="#23272e" stroke-width="2" stroke-linejoin="round"/>
      ${kind === 'xor' ? '<path d="M-41-24C-31-8-31 8-41 24" fill="none" stroke="#e6e8e4" stroke-width="3"/>' : ''}
      ${inverted ? `<circle cx="31" r="5" fill="${fill}" stroke="#23272e" stroke-width="2"/>` : ''}
      <text class="on-part small" x="${kind === 'not' ? -12 : -3}" y="4" fill="${burned ? '#cfc6b8' : '#23272e'}">${kind.toUpperCase()}</text>`;
  },
};
