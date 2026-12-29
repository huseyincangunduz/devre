const MAX_OHMS = 1000;

/** A potentiometer wired as a two-terminal variable resistor. */
export const rheostat = {
  load: true,
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -28, y: -28, w: 56, h: 56 },
  defaults: { r: 500 },
  controls: [{ prop: 'r', kind: 'range', unit: 'Ω', min: 0, max: MAX_OHMS, step: 10 }],
  // The track never reaches a perfect zero.
  elements: ({ r }, [a, b]) => [{ kind: 'R', a, b, r: Math.max(r, 1) }],
  tips: (_, { p }) => (p > 0.25 ? [['warn', 'hotResistor']] : []),
  draw: ({ r }) => `<path class="lead" d="M-60 0H-24M24 0H60"/>
    <rect x="-26" y="-26" width="52" height="52" rx="9" fill="#3b6ea8"/>
    <path d="M-13 13A18.4 18.4 0 1 1 13 13" fill="none" stroke="#cfe0f2" stroke-width="3" stroke-linecap="round"/>
    <g transform="rotate(${-135 + (270 * r) / MAX_OHMS})">
      <circle r="13" fill="#f1ede2"/><path d="M0-3V-11" stroke="#23272e" stroke-width="4" stroke-linecap="round"/>
    </g>`,
};
