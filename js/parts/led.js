import { MIN_AMPS } from '../engine/limits.js';

const NVT = 0.05;
const RATED_AMPS = 0.02;
const BURN_AMPS = 0.06;
/** Forward voltage at 20 mA. */
export const LED_COLORS = {
  red: { vf: 2.0, hex: '#ff4434' },
  yellow: { vf: 2.1, hex: '#ffc928' },
  green: { vf: 2.2, hex: '#3fe07a' },
  blue: { vf: 3.2, hex: '#4a8dff' },
  white: { vf: 3.2, hex: '#f4f8ff' },
};

export const led = {
  load: true,
  terminals: [{ x: -60, y: 0, sign: '+' }, { x: 60, y: 0, sign: '−' }],
  box: { x: -24, y: -24, w: 48, h: 48 },
  defaults: { color: 'red' },
  controls: [{ prop: 'color', kind: 'swatches', values: Object.entries(LED_COLORS).map(([k, c]) => [k, c.hex]) }],
  elements({ color, burned }, [a, b], newNode) {
    if (burned) return [];
    const inner = newNode();
    return [
      { kind: 'D', a, b: inner, nvt: NVT, is: RATED_AMPS / (Math.exp(LED_COLORS[color].vf / NVT) - 1) },
      { kind: 'R', a: inner, b, r: 5 },
    ];
  },
  stress: ({ burned }, { i }) => (burned ? 0 : i / BURN_AMPS),
  tips({ color }, { v, i }) {
    if (i > 0.027) return [['warn', 'ledTooMuch']];
    if (v !== null && v < -0.5) return [['warn', 'ledReversed']];
    if (v > 0.5 && i < 1e-4 && v < LED_COLORS[color].vf) return [['warn', 'ledLowVoltage']];
    return [];
  },
  light: ({ color, burned }, { i }) => ({
    color: LED_COLORS[color].hex,
    level: burned || i < MIN_AMPS ? 0 : Math.min(1, (i / RATED_AMPS) ** 0.45),
  }),
  draw({ color, burned }) {
    const fill = burned ? '#3a3431' : LED_COLORS[color].hex;
    return `<path class="lead" d="M-60 0H-18M16 0H60"/>
      <path d="M16-14.5A21 21 0 1 0 16 14.5z" fill="${fill}" fill-opacity="${burned ? 1 : 0.62}" stroke="${fill}" stroke-width="2.5"/>
      <path d="M-9-9V9L6 0zM7-9V9" fill="#0d1f1b" stroke="#0d1f1b" stroke-width="2" stroke-linejoin="round" opacity=".75"/>
      ${burned ? '<path d="M-14-12L-4-3L-9 4L3 14" fill="none" stroke="#e9dfd2" stroke-width="2"/>' : ''}`;
  },
};
