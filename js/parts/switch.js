export const switchPart = {
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -42, y: -28, w: 84, h: 44 },
  defaults: { closed: false },
  controls: [{ prop: 'closed', kind: 'toggle' }],
  elements: ({ closed }, [a, b]) => (closed ? [{ kind: 'R', a, b, r: 0.01 }] : []),
  draw: ({ closed }) => `<path class="lead" d="M-60 0H-28M28 0H60"/>
    <rect x="-40" y="-9" width="80" height="24" rx="6" fill="#e6e8e4"/>
    <g transform="rotate(${closed ? 0 : -28} -27 0)">
      <path d="M-27 0H27" stroke="#c98a2b" stroke-width="7" stroke-linecap="round"/>
      <circle cx="22" cy="-3" r="8" fill="${closed ? '#2f8f4a' : '#d43d2f'}"/>
    </g>
    <circle cx="-27" cy="0" r="5" fill="#5b625f"/><circle cx="28" cy="2" r="4" fill="#5b625f"/>`,
};
