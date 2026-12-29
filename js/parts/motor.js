const OHMS = 60;
const START_VOLTS = 0.8;
const MAX_VOLTS = 12;
const BURN_VOLTS = 18;

/** Small DC motor as a fixed load; speed follows voltage, direction its sign. */
export const motor = {
  load: true,
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -30, y: -30, w: 60, h: 60 },
  defaults: {},
  controls: [],
  elements: ({ burned }, [a, b]) => (burned ? [] : [{ kind: 'R', a, b, r: OHMS }]),
  stress: ({ burned }, { v }) => (burned ? 0 : Math.abs(v ?? 0) / BURN_VOLTS),
  tips(_, { v }) {
    const volts = Math.abs(v ?? 0);
    if (volts > MAX_VOLTS + 0.5) return [['warn', 'motorTooMuch']];
    return volts > 0.05 && volts < START_VOLTS ? [['warn', 'motorLow']] : [];
  },
  /** Turns per second, positive is clockwise. */
  spin: ({ burned }, { v }) => (burned || Math.abs(v ?? 0) < START_VOLTS ? 0 : v / 6),
  draw: ({ burned }) => `<path class="lead" d="M-60 0H-26M26 0H60"/>
    <circle r="27" fill="${burned ? '#4a4541' : '#aeb7b3'}"/><circle r="22" fill="#59635f"/>
    <g class="rotor">
      ${[0, 120, 240].map((a) => `<path transform="rotate(${a})" d="M0 0C-9-6-8-18 0-20 5-17 6-8 0 0z" fill="${burned ? '#6b645d' : a ? '#f1ede2' : '#ffb648'}"/>`).join('')}
    </g><circle r="4" fill="#23272e"/>`,
};
