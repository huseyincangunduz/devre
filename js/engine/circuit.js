import { PARTS, terminalPos } from '../parts/index.js';
import { MIN_AMPS } from './limits.js';
import { solve } from './solver.js';

export const WIRE_OHMS = 0.01;

/**
 * Solves a document. Parts pushed past their limit are marked `burned` in the
 * document, one at a time, because the first failure usually saves the others.
 */
export function analyze(doc) {
  const burnedNow = [];
  for (;;) {
    const result = solveDocument(doc);
    let worst = null, ratio = 1;
    for (const part of doc.parts) {
      const stress = PARTS[part.type].stress?.(part.props, result.parts.get(part.id)) ?? 0;
      if (stress > ratio) { worst = part; ratio = stress; }
    }
    if (!worst) return { ...result, burnedNow, tips: findTips(doc, result) };
    worst.props.burned = true;
    burnedNow.push(worst.id);
  }
}

function solveDocument(doc) {
  let count = 0;
  const byPosition = new Map();
  const nodes = new Map();
  for (const part of doc.parts) {
    nodes.set(part.id, PARTS[part.type].terminals.map((_, k) => {
      const { x, y } = terminalPos(part, k);
      const key = `${x},${y}`;
      // Terminals that sit on the same point touch each other.
      if (!byPosition.has(key)) byPosition.set(key, count++);
      return byPosition.get(key);
    }));
  }

  const elements = [];
  const firstElement = new Map();
  for (const part of doc.parts) {
    const own = PARTS[part.type].elements?.(part.props, nodes.get(part.id), () => count++) ?? [];
    if (own.length) firstElement.set(part.id, elements.length);
    elements.push(...own);
  }
  const wireStart = elements.length;
  for (const w of doc.wires) {
    elements.push({ kind: 'R', a: nodes.get(w.a[0])[w.a[1]], b: nodes.get(w.b[0])[w.b[1]], r: WIRE_OHMS });
  }

  const s = solve(count, elements);
  const parts = new Map();
  for (const part of doc.parts) {
    const [a, b] = nodes.get(part.id);
    if (b === undefined) { parts.set(part.id, { v: 0, i: 0, p: 0, island: s.island[a] }); continue; }
    const at = firstElement.get(part.id);
    // Between separate islands the voltage is undefined, not zero.
    const v = s.island[a] === s.island[b] ? s.v[a] - s.v[b] : null;
    const i = at === undefined ? 0 : s.i[at];
    parts.set(part.id, { v, i, p: v === null ? 0 : Math.abs(v * i), island: s.island[a] });
  }
  const wires = new Map(doc.wires.map((w, k) => [w.id, { i: s.i[wireStart + k] }]));
  return { parts, wires, converged: s.converged };
}

function findTips(doc, { parts, converged }) {
  const tips = [];
  const add = (level, code, part) => tips.push({ level, code, id: part?.id });
  if (!converged) add('warn', 'noConverge');

  for (const part of doc.parts) {
    const r = parts.get(part.id);
    if (part.props.burned) add('bad', `burned.${part.type}`, part);
    else for (const [level, code] of PARTS[part.type].tips?.(part.props, r) ?? []) add(level, code, part);
  }
  if (tips.length) return tips;

  const sources = doc.parts.filter((p) => PARTS[p.type].source);
  const loads = doc.parts.filter((p) => PARTS[p.type].load);
  if (!doc.parts.length) add('info', 'empty');
  else if (!sources.length) add('info', 'noSource');
  else if (sources.every((p) => Math.abs(parts.get(p.id).i) < MIN_AMPS)) {
    const open = doc.parts.find((p) => p.type === 'switch' && !p.props.closed
      && doc.wires.some((w) => w.a[0] === p.id || w.b[0] === p.id));
    if (open) add('info', 'switchOpen', open);
    else add('info', 'openCircuit');
  } else if (loads.length) add('good', 'works');
  return tips;
}
