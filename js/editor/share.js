import { GRID } from '../parts/index.js';
import { normalize } from './document.js';

/**
 * A circuit as URL text: format letter + base64url. The letter is `a` for
 * deflated JSON or `b` for plain JSON (browsers without CompressionStream).
 *   { p: [[type, x, y, rot, props?]], w: [[part, terminal, part, terminal, color]] }
 * Coordinates are in grid cells and wires refer to parts by index. Published
 * links must keep working: give a changed format a new letter.
 */
const PREFIX = '#d=';
export const MAX_PARTS = 200;
const MAX_WIRES = 400;
const MAX_JSON_BYTES = 100_000;
const MAX_LINK_CHARS = 40_000;

export const isShared = (hash) => hash.startsWith(PREFIX);

/** Hash part of a link, or null when the circuit is too large to share. */
export async function encode(doc) {
  if (doc.parts.length > MAX_PARTS || doc.wires.length > MAX_WIRES) return null;
  doc = normalize(doc); // drops worked-out state such as gate outputs
  const index = new Map(doc.parts.map((p, k) => [p.id, k]));
  const p = doc.parts.map(({ type, x, y, rot, props }) => {
    const row = [type, x / GRID, y / GRID, rot];
    if (Object.keys(props).length && type !== 'button') row.push(props);
    return row;
  });
  const w = doc.wires.map(({ a, b, color }) => [index.get(a[0]), a[1], index.get(b[0]), b[1], color]);
  const bytes = new TextEncoder().encode(JSON.stringify({ p, w }));
  if (typeof CompressionStream === 'undefined') return `${PREFIX}b${toBase64(bytes)}`;
  return `${PREFIX}a${toBase64(await pipe(bytes, new CompressionStream('deflate-raw'), Infinity))}`;
}

/** The circuit in a link's hash, or null when it is damaged or not ours. */
export async function decode(hash) {
  try {
    if (!isShared(hash) || hash.length > MAX_LINK_CHARS) return null;
    const format = hash[PREFIX.length];
    let bytes = fromBase64(hash.slice(PREFIX.length + 1));
    if (format === 'a') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_JSON_BYTES);
    else if (format !== 'b') return null;
    const { p, w } = JSON.parse(new TextDecoder().decode(bytes));
    if (p.length > MAX_PARTS || w.length > MAX_WIRES) return null;
    return normalize({
      parts: p.map(([type, x, y, rot, props], k) => ({ id: `n${k + 1}`, type, x: x * GRID, y: y * GRID, rot, props })),
      wires: w.map(([a, s, b, t, color], k) => ({ id: `n${p.length + k + 1}`, a: [`n${a + 1}`, s], b: [`n${b + 1}`, t], color })),
    });
  } catch { return null; }
}

/** Runs bytes through a stream and stops early when the output passes `limit`. */
async function pipe(bytes, stream, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); throw new Error('too large'); }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function toBase64(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const fromBase64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
