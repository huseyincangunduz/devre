import { GRID, PARTS, terminalsOf } from '../parts/index.js';

export const WIRE_COLORS = { red: '#e2503f', blue: '#4b86d8', orange: '#e79a3c', green: '#4fb06d', gray: '#9aa7a2' };
const MAX_COORDINATE = 20000;

/**
 * Rebuilds a document from untrusted data (a link, old storage), keeping only
 * what the editor understands. Drawings are inserted as markup, so no foreign
 * string may survive in props. Returns null when the structure is broken.
 */
export function normalize(raw) {
  if (!Array.isArray(raw?.parts) || !Array.isArray(raw.wires)) return null;
  const parts = new Map();
  for (const p of raw.parts) {
    if (!p || typeof p.id !== 'string' || !/^\w{1,20}$/.test(p.id) || parts.has(p.id)) return null;
    if (typeof p.type !== 'string' || !Object.hasOwn(PARTS, p.type)) return null;
    if (![p.x, p.y].every((n) => Number.isFinite(n) && Math.abs(n) <= MAX_COORDINATE)) return null;
    parts.set(p.id, {
      id: p.id, type: p.type,
      x: Math.round(p.x / GRID) * GRID, y: Math.round(p.y / GRID) * GRID,
      rot: [0, 1, 2, 3].includes(p.rot) ? p.rot : 0,
      props: cleanProps(PARTS[p.type], p.props),
    });
  }
  const wires = [];
  const ids = new Set(parts.keys());
  const end = (e) => (Array.isArray(e) && parts.has(e[0]) && Number.isInteger(e[1])
    && terminalsOf(parts.get(e[0]))[e[1]] ? [e[0], e[1]] : null);
  for (const w of raw.wires) {
    const a = end(w?.a), b = end(w?.b);
    if (!a || !b || typeof w.id !== 'string' || !/^\w{1,20}$/.test(w.id) || ids.has(w.id)) return null;
    ids.add(w.id);
    wires.push({ id: w.id, a, b, color: typeof w.color === 'string' && Object.hasOwn(WIRE_COLORS, w.color) ? w.color : 'orange' });
  }
  return { parts: [...parts.values()], wires };
}

function cleanProps(def, raw) {
  const props = { ...def.defaults };
  for (const c of def.controls) {
    const value = raw?.[c.prop];
    const ok = c.kind === 'toggle' ? typeof value === 'boolean'
      : c.kind === 'swatches' ? c.values.some(([k]) => k === value)
        : c.kind === 'choice' ? c.values.includes(value)
          : Number.isFinite(value);
    if (ok) props[c.prop] = typeof value === 'number' ? Math.min(c.max, Math.max(c.min, value)) : value;
  }
  if (def.stress && raw?.burned === true) props.burned = true;
  return props;
}
