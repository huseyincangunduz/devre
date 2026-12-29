import { battery, supply } from './source.js';
import { resistor } from './resistor.js';
import { led } from './led.js';
import { switchPart } from './switch.js';
import { bulb } from './bulb.js';
import { rheostat } from './rheostat.js';
import { pushButton } from './button.js';
import { motor } from './motor.js';

/** A bend or a branch in the wiring. */
const junction = { terminals: [{ x: 0, y: 0 }], defaults: {}, controls: [], draw: () => '' };

export const PARTS = { battery, supply, switch: switchPart, button: pushButton, resistor, rheostat, led, bulb, motor, junction };
export const PALETTE = ['battery', 'supply', 'switch', 'button', 'resistor', 'rheostat', 'led', 'bulb', 'motor'];
export const GRID = 20;

export function rotate({ x, y }, quarterTurns) {
  for (let k = 0; k < quarterTurns; k++) [x, y] = [-y, x];
  return { x: x || 0, y: y || 0 };
}

export function terminalPos(part, index) {
  const o = rotate(PARTS[part.type].terminals[index], part.rot);
  return { x: part.x + o.x, y: part.y + o.y };
}

/** Direction a wire should leave the terminal in, or null for junctions. */
export function terminalDir(part, index) {
  const t = PARTS[part.type].terminals[index];
  return t.x ? rotate({ x: Math.sign(t.x), y: 0 }, part.rot) : null;
}

export function partBox(part) {
  const b = PARTS[part.type].box;
  if (!b) return null;
  const p = rotate(b, part.rot), q = rotate({ x: b.x + b.w, y: b.y + b.h }, part.rot);
  return {
    x1: part.x + Math.min(p.x, q.x), y1: part.y + Math.min(p.y, q.y),
    x2: part.x + Math.max(p.x, q.x), y2: part.y + Math.max(p.y, q.y),
  };
}
