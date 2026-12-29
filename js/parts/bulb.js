import { MIN_AMPS } from '../engine/limits.js';

/** 6 V, 0.5 W. A real filament's resistance rises with heat; here it is fixed. */
const RATED_WATTS = 0.5;
const OHMS = 6 ** 2 / RATED_WATTS;

export const bulb = {
  load: true,
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -26, y: -28, w: 52, h: 54 },
  defaults: {},
  controls: [],
  elements: ({ burned }, [a, b]) => (burned ? [] : [{ kind: 'R', a, b, r: OHMS }]),
  stress: ({ burned }, { p }) => (burned ? 0 : p / (2.5 * RATED_WATTS)),
  tips: (_, { p }) => (p > 1.3 * RATED_WATTS ? [['warn', 'bulbTooMuch']] : []),
  light: ({ burned }, { i, p }) => ({
    color: '#ffd25e',
    level: burned || Math.abs(i) < MIN_AMPS ? 0 : Math.min(1, (p / RATED_WATTS) ** 0.7),
  }),
  draw: ({ burned }) => `<path class="lead" d="M-60 0H-14M14 0H60"/>
    <rect x="-13" y="6" width="26" height="19" rx="3" fill="#9aa19d"/>
    <path d="M-13 13H13M-13 19H13" stroke="#6b726e" stroke-width="2"/>
    <circle cy="-5" r="21" fill="${burned ? '#4a4541' : '#fff6da'}" fill-opacity="${burned ? 0.9 : 0.55}" stroke="#f3ead0" stroke-width="2"/>
    <path d="${burned ? 'M-8 8V-6L-4-10M4-3L8-6V8' : 'M-8 8V-6L-4-12L0-5L4-12L8-6V8'}" fill="none" stroke="${burned ? '#cfc6b8' : '#a35a12'}" stroke-width="2.4" stroke-linejoin="round"/>`,
};
