const part = (id, type, x, y, props = {}, rot = 0) => ({ id, type, x, y, rot, props });
const wire = (from, to, color = 'orange') => {
  const end = (s) => [s.slice(0, -1), s.endsWith('+') ? 0 : 1];
  return { a: end(from), b: end(to), color };
};
/** In wire(): "x+" is the first terminal of part x, "x-" the second. */
const example = (key, parts, wires) => ({
  key,
  doc: { parts, wires: wires.map((w, k) => ({ id: `w${k + 1}`, ...w })) },
});

export const EXAMPLES = [
  example('firstLed', [
    part('b', 'battery', 0, 100, { v: 9 }), part('s', 'switch', -160, -60, { closed: false }),
    part('r', 'resistor', 0, -60, { r: 470 }), part('l', 'led', 160, -60, { color: 'red' }),
  ], [wire('b+', 's+', 'red'), wire('s-', 'r+'), wire('r-', 'l+'), wire('l-', 'b-', 'blue')]),

  example('series', [
    part('b', 'battery', 0, 100, { v: 6 }), part('x', 'bulb', -80, -60), part('y', 'bulb', 80, -60),
  ], [wire('b+', 'x+', 'red'), wire('x-', 'y+'), wire('y-', 'b-', 'blue')]),

  example('parallel', [
    part('b', 'battery', 0, 140, { v: 6 }), part('x', 'bulb', 0, 0), part('y', 'bulb', 0, -120),
  ], [wire('b+', 'x+', 'red'), wire('x+', 'y+', 'red'), wire('y-', 'x-', 'blue'), wire('x-', 'b-', 'blue')]),

  example('noResistor', [
    part('b', 'battery', 0, 100, { v: 9 }), part('s', 'switch', -80, -60, { closed: false }),
    part('l', 'led', 80, -60, { color: 'green' }),
  ], [wire('b+', 's+', 'red'), wire('s-', 'l+'), wire('l-', 'b-', 'blue')]),

  example('reversed', [
    part('b', 'battery', 0, 100, { v: 9 }), part('r', 'resistor', -80, -60, { r: 470 }),
    part('l', 'led', 80, -60, { color: 'yellow' }, 2),
  ], [wire('b+', 'r+', 'red'), wire('r-', 'l-'), wire('l+', 'b-', 'blue')]),

  example('twoBranches', [
    part('b', 'battery', 0, 160, { v: 9 }),
    part('s', 'switch', -160, 20, { closed: true }), part('r', 'resistor', 0, 20, { r: 470 }), part('l', 'led', 160, 20, { color: 'red' }),
    part('t', 'switch', -160, -100, { closed: false }), part('q', 'resistor', 0, -100, { r: 330 }), part('m', 'led', 160, -100, { color: 'blue' }),
  ], [
    wire('b+', 's+', 'red'), wire('s-', 'r+'), wire('r-', 'l+'), wire('l-', 'b-', 'blue'),
    wire('s+', 't+', 'red'), wire('t-', 'q+'), wire('q-', 'm+'), wire('m-', 'l-', 'blue'),
  ]),
];
