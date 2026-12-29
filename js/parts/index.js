import { battery, supply } from './source.js';
import { resistor } from './resistor.js';
import { led } from './led.js';
import { switchPart } from './switch.js';
import { bulb } from './bulb.js';
import { rheostat } from './rheostat.js';
import { pushButton } from './button.js';
import { motor } from './motor.js';
import { gate } from './gate.js';
import { label } from './label.js';

/** A bend or a branch in the wiring. */
const junction = { terminals: [{ x: 0, y: 0 }], defaults: {}, controls: [], draw: () => '' };

export const PARTS = { battery, supply, switch: switchPart, button: pushButton, resistor, rheostat, led, bulb, motor, gate, label, junction };
export const PALETTE = ['battery', 'supply', 'switch', 'button', 'resistor', 'rheostat', 'led', 'bulb', 'motor', 'gate', 'label'];
export const GRID = 20;

export function rotate({ x, y }, quarterTurns) {
  for (let k = 0; k < quarterTurns; k++) [x, y] = [-y, x];
  return { x: x || 0, y: y || 0 };
}

/** Terminals of a part; for some types they depend on its settings. */
export const terminalsOf = ({ type, props }) => PARTS[type].terminalsFor?.(props) ?? PARTS[type].terminals;

export function terminalPos(part, index) {
  const o = rotate(terminalsOf(part)[index], part.rot);
  return { x: part.x + o.x, y: part.y + o.y };
}

/** Direction a wire should leave the terminal in, or null for junctions. */
export function terminalDir(part, index) {
  const { x, y } = terminalsOf(part)[index];
  if (!x && !y) return null;
  return rotate(Math.abs(x) >= Math.abs(y) ? { x: Math.sign(x), y: 0 } : { x: 0, y: Math.sign(y) }, part.rot);
}

export function partBox(part) {
  const b = PARTS[part.type].boxFor?.(part.props) ?? PARTS[part.type].box;
  if (!b) return null;
  const p = rotate(b, part.rot), q = rotate({ x: b.x + b.w, y: b.y + b.h }, part.rot);
  return {
    x1: part.x + Math.min(p.x, q.x), y1: part.y + Math.min(p.y, q.y),
    x2: part.x + Math.max(p.x, q.x), y2: part.y + Math.max(p.y, q.y),
  };
}
