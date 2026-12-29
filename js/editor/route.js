import { PARTS, partBox, terminalDir, terminalPos, terminalsOf } from '../parts/index.js';

const STUB = 20;

/** Orthogonal paths for all wires: Map(wire id → [{x, y}, …]). */
export function routeAll(doc) {
  const byId = new Map(doc.parts.map((p) => [p.id, p]));
  const boxes = doc.parts.filter((p) => !PARTS[p.type].note).map(partBox).filter(Boolean); // notes never bend wires
  // The value under a part and its name above are text only, so crossing them is merely discouraged.
  const labels = doc.parts.filter((p) => partBox(p) && p.rot % 2 === 0 && !PARTS[p.type].hideReading).flatMap((p) => {
    const b = partBox(p), half = (p.props.name?.length ?? 0) * 4;
    const value = { x1: p.x - 45, x2: p.x + 45, y1: b.y2, y2: b.y2 + 24 };
    return half ? [value, { x1: p.x - half, x2: p.x + half, y1: b.y1 - 24, y2: b.y1 }] : [value];
  });
  const terminals = doc.parts.flatMap((p) => terminalsOf(p).map((_, k) => terminalPos(p, k)));
  const placed = [];
  const routes = new Map();
  for (const w of doc.wires) {
    const pa = byId.get(w.a[0]), pb = byId.get(w.b[0]);
    const path = route(
      { ...terminalPos(pa, w.a[1]), dir: terminalDir(pa, w.a[1]) },
      { ...terminalPos(pb, w.b[1]), dir: terminalDir(pb, w.b[1]) },
      { boxes, labels, terminals, placed },
    );
    placed.push(...segments(path));
    routes.set(w.id, path);
  }
  return routes;
}

/** Tries simple H/V shapes between two ends and keeps the cheapest one. */
export function route(a, b, { boxes = [], labels = [], terminals = [], placed = [] } = {}) {
  let best = null, bestCost = Infinity;
  for (const s of stubs(a)) {
    for (const e of stubs(b)) {
      for (const middle of shapes(s, e)) {
        const path = tidy([a, s, ...middle, e, b]);
        if (!path) continue;
        const cost = price(path, a, b, { boxes, labels, terminals, placed });
        if (cost < bestCost) { best = path; bestCost = cost; }
      }
    }
  }
  return best ?? [pt(a), pt(b)];
}

const pt = ({ x, y }) => ({ x, y });
const stubs = (t) => (t.dir ? [{ x: t.x + t.dir.x * STUB, y: t.y + t.dir.y * STUB }, pt(t)] : [pt(t)]);

function shapes(s, e) {
  const around = (p, q) => [p, q, Math.round((p + q) / 40) * 20,
    Math.min(p, q) - 40, Math.min(p, q) - 80, Math.max(p, q) + 40, Math.max(p, q) + 80];
  return [
    ...around(s.x, e.x).map((x) => [{ x, y: s.y }, { x, y: e.y }]),
    ...around(s.y, e.y).map((y) => [{ x: s.x, y }, { x: e.x, y }]),
  ];
}

/** Drops repeated and in-line points; null when the path doubles back. */
function tidy(points) {
  const out = [];
  for (const p of points.map(pt)) {
    const prev = out.at(-1), before = out.at(-2);
    if (prev && prev.x === p.x && prev.y === p.y) continue;
    if (before) {
      const u = { x: prev.x - before.x, y: prev.y - before.y }, v = { x: p.x - prev.x, y: p.y - prev.y };
      if (u.x * v.y === u.y * v.x) {
        if (u.x * v.x + u.y * v.y < 0) return null;
        out.pop();
      }
    }
    out.push(p);
  }
  return out.length > 1 ? out : null;
}

export const segments = (path) => path.slice(1).map((q, k) => [path[k], q]);

function price(path, a, b, { boxes, labels, terminals, placed }) {
  const parts = segments(path);
  let cost = (path.length - 2) * 25;
  const leaving = (from, to, dir) => {
    if (!dir) return 0;
    const dot = Math.sign(to.x - from.x) * dir.x + Math.sign(to.y - from.y) * dir.y;
    return dot > 0 ? 0 : dot === 0 ? 90 : 400;
  };
  cost += leaving(path[0], path[1], a.dir) + leaving(path.at(-1), path.at(-2), b.dir);
  for (const [p, q] of parts) {
    const x1 = Math.min(p.x, q.x), x2 = Math.max(p.x, q.x), y1 = Math.min(p.y, q.y), y2 = Math.max(p.y, q.y);
    cost += x2 - x1 + y2 - y1;
    for (const o of boxes) if (x2 > o.x1 && x1 < o.x2 && y2 > o.y1 && y1 < o.y2) cost += 300;
    for (const o of labels) if (x2 > o.x1 && x1 < o.x2 && y2 > o.y1 && y1 < o.y2) cost += 60;
    for (const t of terminals) {
      const own = (t.x === a.x && t.y === a.y) || (t.x === b.x && t.y === b.y);
      if (!own && t.x >= x1 && t.x <= x2 && t.y >= y1 && t.y <= y2) cost += 200;
    }
    // Two wires lying on each other look like one.
    for (const [r, s] of placed) {
      if (y1 === y2 && r.y === s.y && r.y === y1) cost += 3 * Math.max(0, Math.min(x2, Math.max(r.x, s.x)) - Math.max(x1, Math.min(r.x, s.x)));
      if (x1 === x2 && r.x === s.x && r.x === x1) cost += 3 * Math.max(0, Math.min(y2, Math.max(r.y, s.y)) - Math.max(y1, Math.min(r.y, s.y)));
    }
  }
  return cost;
}

/** SVG path data with rounded corners. */
export function pathData(path, radius = 10) {
  let d = `M${path[0].x} ${path[0].y}`;
  for (let k = 1; k < path.length - 1; k++) {
    const [p, c, n] = [path[k - 1], path[k], path[k + 1]];
    const towards = (q) => {
      const len = Math.hypot(q.x - c.x, q.y - c.y), r = Math.min(radius, len / 2);
      return `${c.x + ((q.x - c.x) / len) * r} ${c.y + ((q.y - c.y) / len) * r}`;
    };
    d += `L${towards(p)}Q${c.x} ${c.y} ${towards(n)}`;
  }
  return `${d}L${path.at(-1).x} ${path.at(-1).y}`;
}

/** Closest point on a path. */
export function nearestOn(path, p) {
  let best = { d: Infinity };
  for (const [a, b] of segments(path)) {
    const x = Math.min(Math.max(p.x, Math.min(a.x, b.x)), Math.max(a.x, b.x));
    const y = Math.min(Math.max(p.y, Math.min(a.y, b.y)), Math.max(a.y, b.y));
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < best.d) best = { x, y, d };
  }
  return best;
}
