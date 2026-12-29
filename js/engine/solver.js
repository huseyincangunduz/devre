/**
 * Nodal analysis for small DC circuits. Knows nothing about parts or drawing.
 *
 * Elements (currents are reported from a to b, except sources):
 *   { kind: 'R', a, b, r }          resistor
 *   { kind: 'V', a, b, v, r }       source with internal resistance r; a is +,
 *                                   reported current is what leaves the + terminal
 *   { kind: 'D', a, b, is, nvt }    diode, a is the anode
 *
 * Every element has a conductance, so the matrix stays regular once one node
 * per connected island is grounded.
 */
const LEAK = 1e-9;
const MAX_ITERATIONS = 300;

export function solve(nodeCount, elements) {
  const island = findIslands(nodeCount, elements);
  const grounded = new Set(island);
  const diodeV = elements.map(() => 0);
  let v = new Array(nodeCount).fill(0);
  let converged = false;

  for (let n = 0; n < MAX_ITERATIONS && !converged; n++) {
    const { m, rhs } = buildMatrix(nodeCount, elements, grounded, diodeV);
    const next = gauss(m, rhs);
    converged = next.every((x, k) => Math.abs(x - v[k]) < 1e-9 + 1e-9 * Math.abs(x));
    v = next;
    elements.forEach((e, k) => {
      if (e.kind !== 'D') return;
      const wanted = v[e.a] - v[e.b];
      const limited = limitJunction(wanted, diodeV[k], e);
      if (Math.abs(limited - wanted) > 1e-9) converged = false;
      diodeV[k] = limited;
    });
  }

  const i = elements.map((e, k) => {
    const d = v[e.a] - v[e.b];
    if (e.kind === 'R') return d / e.r;
    if (e.kind === 'V') return (e.v - d) / e.r;
    return diodeCurrent(e, diodeV[k]);
  });
  return { v, i, island, converged };
}

function buildMatrix(size, elements, grounded, diodeV) {
  const m = Array.from({ length: size }, () => new Float64Array(size));
  const rhs = new Float64Array(size);
  const conductance = (a, b, g) => {
    m[a][a] += g; m[b][b] += g; m[a][b] -= g; m[b][a] -= g;
  };
  const inject = (a, b, amps) => { rhs[a] += amps; rhs[b] -= amps; };

  elements.forEach((e, k) => {
    if (e.a === e.b) return;
    if (e.kind === 'R') conductance(e.a, e.b, 1 / e.r);
    else if (e.kind === 'V') {
      conductance(e.a, e.b, 1 / e.r);
      inject(e.a, e.b, e.v / e.r);
    } else {
      const g = (e.is / e.nvt) * Math.exp(diodeV[k] / e.nvt) + LEAK;
      conductance(e.a, e.b, g);
      inject(e.a, e.b, g * diodeV[k] - diodeCurrent(e, diodeV[k]));
    }
  });
  for (const n of grounded) {
    for (let k = 0; k < size; k++) m[n][k] = m[k][n] = 0;
    m[n][n] = 1;
    rhs[n] = 0;
  }
  return { m, rhs };
}

const diodeCurrent = (e, v) => e.is * (Math.exp(v / e.nvt) - 1) + LEAK * v;

/** Keeps Newton steps on the exponential from overshooting (SPICE's pnjlim). */
function limitJunction(next, prev, { is, nvt }) {
  const critical = nvt * Math.log(nvt / (Math.SQRT2 * is));
  if (next <= critical || Math.abs(next - prev) <= 2 * nvt) return next;
  if (prev <= 0) return nvt * Math.log(next / nvt);
  const arg = 1 + (next - prev) / nvt;
  return arg > 0 ? prev + nvt * Math.log(arg) : critical;
}

/** Returns, per node, the lowest node index reachable through elements. */
function findIslands(count, elements) {
  const parent = Array.from({ length: count }, (_, k) => k);
  const root = (k) => {
    while (parent[k] !== k) k = parent[k] = parent[parent[k]];
    return k;
  };
  for (const { a, b } of elements) {
    const x = root(a), y = root(b);
    parent[Math.max(x, y)] = Math.min(x, y);
  }
  return parent.map((_, k) => root(k));
}

function gauss(m, rhs) {
  const n = rhs.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (p !== c) {
      [m[p], m[c]] = [m[c], m[p]];
      [rhs[p], rhs[c]] = [rhs[c], rhs[p]];
    }
    for (let r = c + 1; r < n; r++) {
      const f = m[r][c] / m[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) m[r][k] -= f * m[c][k];
      rhs[r] -= f * rhs[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = rhs[r];
    for (let k = r + 1; k < n; k++) s -= m[r][k] * x[k];
    x[r] = s / m[r][r];
  }
  return x;
}
