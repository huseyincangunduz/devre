import { analyze } from '../engine/circuit.js';
import { GRID, PARTS } from '../parts/index.js';

const STORAGE_KEY = 'devre.v1';
const HISTORY_LIMIT = 100;

/** Holds the document, selection, history and the latest solution. */
export class Store {
  doc = { parts: [], wires: [] };
  selected = null;
  result = null;
  #undo = [];
  #redo = [];
  #mergeKey = null;
  #listeners = new Set();

  subscribe(fn) { this.#listeners.add(fn); }
  emit(change = {}) { for (const fn of this.#listeners) fn(change); }

  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }

  part(id) { return this.doc.parts.find((p) => p.id === id); }
  wire(id) { return this.doc.wires.find((w) => w.id === id); }

  /**
   * Applies an undoable edit. Consecutive edits with the same `merge` key
   * (dragging a slider, moving a part) become one undo step.
   */
  edit(fn, { merge = null, solve = true } = {}) {
    if (!merge || merge !== this.#mergeKey) {
      this.#undo.push(copy(this.doc));
      if (this.#undo.length > HISTORY_LIMIT) this.#undo.shift();
      this.#redo = [];
    }
    this.#mergeKey = merge;
    fn(this.doc);
    if (solve) this.refresh(); else this.emit({ moving: true });
  }

  endMerge() { this.#mergeKey = null; }

  refresh() {
    this.#dropLooseJunctions();
    this.result = analyze(this.doc);
    if (this.selected && !this.part(this.selected) && !this.wire(this.selected)) this.selected = null;
    this.#save();
    this.emit({ burned: this.result.burnedNow });
  }

  select(id) {
    if (this.selected === id) return;
    this.selected = id;
    this.emit();
  }

  undo() { this.#step(this.#undo, this.#redo); }
  redo() { this.#step(this.#redo, this.#undo); }
  #step(from, to) {
    if (!from.length) return;
    to.push(copy(this.doc));
    this.doc = from.pop();
    this.#mergeKey = null;
    this.refresh();
  }

  newId() {
    const used = new Set([...this.doc.parts, ...this.doc.wires].map((o) => o.id));
    let n = used.size + 1;
    while (used.has(`n${n}`)) n++;
    return `n${n}`;
  }

  addPart(type, x, y, options) {
    const id = this.newId();
    this.edit((d) => d.parts.push({ id, type, x: snap(x), y: snap(y), rot: 0, props: { ...PARTS[type].defaults } }), options);
    return id;
  }

  remove(id) {
    if (!id) return;
    this.edit((d) => {
      d.parts = d.parts.filter((p) => p.id !== id);
      d.wires = d.wires.filter((w) => w.id !== id && w.a[0] !== id && w.b[0] !== id);
    });
  }

  rotate(id) {
    if (this.part(id)) this.edit(() => { const p = this.part(id); p.rot = (p.rot + 1) % 4; });
  }

  /** Turns a part around in place: wires stay put but meet the other terminal. */
  flip(id) {
    if (!PARTS[this.part(id)?.type]?.box) return;
    this.edit((d) => {
      this.part(id).rot = (this.part(id).rot + 2) % 4;
      for (const end of d.wires.flatMap((w) => [w.a, w.b])) if (end[0] === id) end[1] = 1 - end[1];
    });
  }

  /** Holds or releases a push button. Not an edit, so it is not undoable. */
  press(id, closed) {
    const p = this.part(id);
    if (!p || p.props.closed === closed) return;
    p.props.closed = closed;
    this.refresh();
  }

  toggleSwitch(id) { this.edit(() => { const { props } = this.part(id); props.closed = !props.closed; }); }

  /**
   * Connects two ends. An end is either { at: [part id, terminal] },
   * { wire: id, x, y } (branch from a wire) or { x, y } (a free corner).
   */
  connect(from, to) {
    const same = from.at && to.at && from.at[0] === to.at[0] && from.at[1] === to.at[1];
    const exists = from.at && to.at && this.doc.wires.some((w) =>
      (eq(w.a, from.at) && eq(w.b, to.at)) || (eq(w.a, to.at) && eq(w.b, from.at)));
    if (same || exists) return null;
    let last;
    this.edit((d) => {
      const a = this.#resolveEnd(d, from), b = this.#resolveEnd(d, to);
      d.wires.push({ id: this.newId(), a, b, color: this.#wireColor(a, b) });
      last = b;
    });
    return last;
  }

  splitWire(id, at) {
    let junction;
    this.edit((d) => { [junction] = this.#resolveEnd(d, { wire: id, ...at }); });
    return junction;
  }

  #resolveEnd(d, end) {
    if (end.at) return end.at;
    const j = this.newId();
    d.parts.push({ id: j, type: 'junction', x: snap(end.x), y: snap(end.y), rot: 0, props: {} });
    if (end.wire) {
      const old = d.wires.find((w) => w.id === end.wire);
      const rest = { id: this.newId(), a: [j, 0], b: old.b, color: old.color };
      old.b = [j, 0];
      d.wires.push(rest);
    }
    return [j, 0];
  }

  /** Red from +, blue from −, otherwise continue the neighbour's colour. */
  #wireColor(a, b) {
    for (const [id, terminal] of [a, b]) {
      const p = this.part(id);
      if (PARTS[p.type].source) return terminal === 0 ? 'red' : 'blue';
    }
    for (const [id] of [a, b]) {
      if (this.part(id).type !== 'junction') continue;
      const next = this.doc.wires.find((w) => w.a[0] === id || w.b[0] === id);
      if (next) return next.color;
    }
    return 'orange';
  }

  #dropLooseJunctions() {
    const used = new Set(this.doc.wires.flatMap((w) => [w.a[0], w.b[0]]));
    this.doc.parts = this.doc.parts.filter((p) => p.type !== 'junction' || used.has(p.id));
  }

  replace(doc) {
    this.selected = null;
    this.edit(() => { this.doc = structuredClone(doc); });
  }

  #save() {
    // Storage can be blocked inside an iframe; the editor works without it.
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(copy(this.doc))); } catch { /* not saved */ }
  }

  /** Loads the last session; false when there is none or it is unreadable. */
  restore() {
    try {
      const doc = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!isValid(doc)) return false;
      this.doc = doc;
      this.refresh();
      return true;
    } catch { return false; }
  }
}

export const snap = (n) => Math.round(n / GRID) * GRID;

/** Snapshot for history and storage, where no button is being held. */
function copy(doc) {
  const c = structuredClone(doc);
  for (const p of c.parts) if (p.type === 'button') p.props.closed = false;
  return c;
}

const eq = (a, b) => a[0] === b[0] && a[1] === b[1];

function isValid(doc) {
  if (!Array.isArray(doc?.parts) || !Array.isArray(doc.wires)) return false;
  const types = new Map(doc.parts.map((p) => [p.id, p.type]));
  const okEnd = ([id, t]) => PARTS[types.get(id)]?.terminals[t] !== undefined;
  return doc.parts.every((p) => PARTS[p.type] && Number.isFinite(p.x) && Number.isFinite(p.y) && p.props)
    && doc.wires.every((w) => okEnd(w.a) && okEnd(w.b));
}
