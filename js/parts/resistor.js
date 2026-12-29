const COLORS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'gray', 'white'];
const HEX = {
  black: '#1b1b1b', brown: '#7a4420', red: '#cc2d22', orange: '#ec7a1c', yellow: '#f2cb2f', green: '#2f8f4a',
  blue: '#2b62c4', violet: '#8347b3', gray: '#8b8f94', white: '#f7f7f5', gold: '#b8902f', silver: '#b9bec4',
};

/** Four-band code. Values with more than two significant digits are rounded. */
export function bands(ohms) {
  let exponent = Math.floor(Math.log10(ohms) + 1e-9) - 1;
  let digits = Math.round(ohms / 10 ** exponent);
  if (digits === 100) { digits = 10; exponent++; }
  const multiplier = exponent === -1 ? 'gold' : exponent === -2 ? 'silver' : COLORS[exponent];
  return [COLORS[Math.floor(digits / 10)], COLORS[digits % 10], multiplier, 'gold'];
}

export const resistor = {
  load: true,
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -38, y: -16, w: 76, h: 32 },
  defaults: { r: 330 },
  controls: [{ prop: 'r', kind: 'presets', unit: 'Ω', values: [100, 220, 330, 470, 1000, 10000], min: 1, max: 10e6 }],
  elements: ({ r }, [a, b]) => [{ kind: 'R', a, b, r }],
  tips: (_, { p }) => (p > 0.25 ? [['warn', 'hotResistor']] : []),
  draw({ r }) {
    const stripes = bands(r)
      .map((c, k) => `<rect x="${[-22, -9, 4, 20][k]}" y="-12" width="6" height="24" fill="${HEX[c]}"/>`).join('');
    return `<path class="lead" d="M-60 0H-34M34 0H60"/>
      <path d="M-36-8a8 8 0 0 1 8-7c6 0 7 3 12 3H16c5 0 6-3 12-3a8 8 0 0 1 8 7V8a8 8 0 0 1-8 7c-6 0-7-3-12-3H-16c-5 0-6 3-12 3a8 8 0 0 1-8-7z" fill="#e3c79a"/>${stripes}`;
  },
};
