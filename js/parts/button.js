/** Momentary push button; `closed` is true only while it is held. */
export const pushButton = {
  terminals: [{ x: -60, y: 0 }, { x: 60, y: 0 }],
  box: { x: -28, y: -26, w: 56, h: 52 },
  defaults: { closed: false },
  controls: [],
  elements: ({ closed }, [a, b]) => (closed ? [{ kind: 'R', a, b, r: 0.01 }] : []),
  draw: ({ closed }) => `<path class="lead" d="M-60 0H-24M24 0H60"/>
    <rect x="-26" y="-24" width="52" height="48" rx="8" fill="#e6e8e4"/>
    <circle r="18" fill="#7c1f16"/><circle cy="${closed ? 0 : -4}" r="${closed ? 15 : 17}" fill="${closed ? '#b93527' : '#e2503f'}"/>`,
};
