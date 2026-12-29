/** Battery and bench supply behave alike; only their look and controls differ. */
const SOURCE_OHMS = 0.5;

const base = {
  source: true,
  terminals: [{ x: -60, y: 0, sign: '+' }, { x: 60, y: 0, sign: '−' }],
  box: { x: -46, y: -24, w: 92, h: 48 },
  elements: ({ v }, [a, b]) => [{ kind: 'V', a, b, v, r: SOURCE_OHMS }],
  tips({ v }, r) {
    if (v > 0 && Math.abs(r.i) > (0.5 * v) / SOURCE_OHMS) return [['bad', 'short']];
    return [];
  },
};

const leads = '<path class="lead" d="M-60 0H-44M44 0H60"/>';

export const battery = {
  ...base,
  defaults: { v: 9 },
  controls: [{ prop: 'v', kind: 'presets', unit: 'V', values: [1.5, 3, 4.5, 6, 9, 12], min: 0.1, max: 48 }],
  draw: ({ v }, fmt) => `${leads}
    <rect x="-46" y="-9" width="6" height="18" rx="2" fill="#d9dde0"/>
    <rect x="-41" y="-22" width="84" height="44" rx="7" fill="#23272e"/>
    <path d="M-34-22H-12V22H-34a7 7 0 0 1-7-7V-15a7 7 0 0 1 7-7z" fill="#d98324"/>
    <path d="M-27-6V6M-33 0H-21" stroke="#23272e" stroke-width="3" stroke-linecap="round"/>
    <text class="on-part" x="14" y="5" fill="#fff">${fmt.value(v, 'V')}</text>`,
};

export const supply = {
  ...base,
  defaults: { v: 5 },
  controls: [{ prop: 'v', kind: 'range', unit: 'V', min: 0, max: 24, step: 0.5 }],
  draw: ({ v }, fmt) => `${leads}
    <rect x="-46" y="-24" width="92" height="48" rx="6" fill="#e6e8e4"/>
    <rect x="-30" y="-16" width="60" height="26" rx="3" fill="#12211d"/>
    <text class="on-part" x="0" y="2" fill="#8df0b8">${fmt.value(v, 'V')}</text>
    <circle cx="-38" cy="16" r="3.5" fill="#d43d2f"/><circle cx="38" cy="16" r="3.5" fill="#23272e"/>`,
};
