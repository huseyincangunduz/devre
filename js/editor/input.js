import { terminalDir, terminalPos, terminalsOf } from '../parts/index.js';
import { nearestOn, pathData, route } from './route.js';
import { snap } from './store.js';

const TAP_SLOP = 6;

/** Pointer and keyboard handling for the canvas and the palette. */
export class Input {
  #pointers = new Map();
  #gesture = null;
  /** Wire start chosen by tapping a terminal instead of dragging. */
  #pending = null;
  /** Push button being held down. */
  #held = null;

  constructor(view, store) {
    Object.assign(this, { view, store });
    const { svg } = view;
    svg.addEventListener('pointerdown', (e) => this.#down(e));
    window.addEventListener('pointermove', (e) => this.#move(e));
    window.addEventListener('pointerup', (e) => this.#up(e));
    window.addEventListener('pointercancel', (e) => this.#cancel(e));
    svg.addEventListener('wheel', (e) => {
      e.preventDefault();
      view.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)));
    }, { passive: false });
    svg.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.#key(e));
    window.addEventListener('keyup', () => this.#release());
    window.addEventListener('blur', () => this.#release());
  }

  /** Starts a drag that began on a palette button. */
  startPalette(e, type) {
    if (e.button) return;
    this.#gesture = { kind: 'palette', type, id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  addAtCenter(type) {
    const r = this.view.svg.getBoundingClientRect();
    const c = this.view.toWorld(r.left + r.width / 2, r.top + r.height / 2);
    const taken = (x, y) => this.store.doc.parts.some((p) => Math.abs(p.x - x) < 130 && Math.abs(p.y - y) < 70);
    let [x, y] = [snap(c.x), snap(c.y)];
    for (let k = 1; taken(x, y) && k < 40; k++) {
      x = snap(c.x) + [0, 160, -160][k % 3];
      y = snap(c.y) + Math.ceil(k / 6) * 80 * (k % 2 ? 1 : -1);
    }
    this.view.autoFit = false;
    const id = this.store.addPart(type, x, y);
    this.store.select(id);
    this.view.reveal(id);
  }

  #down(e) {
    if (e.button === 1 || e.button === 2) return;
    this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.#pointers.size === 2) { this.#abort(); this.#gesture = { kind: 'pinch' }; return; }
    if (this.#gesture) return;
    const base = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const partId = e.target.closest?.('[data-part]')?.dataset.part;
    const terminal = e.target.closest?.('[data-terminal]');
    const wire = e.target.closest?.('[data-wire]');
    if (terminal) this.#gesture = { ...base, kind: 'wire', from: { at: [partId, Number(terminal.dataset.terminal)] } };
    else if (partId) {
      const p = this.store.part(partId);
      this.#gesture = { ...base, kind: 'part', part: partId, px: p.x, py: p.y };
      if (p.type === 'button' && !this.#pending) this.#hold(partId);
    } else this.#gesture = { ...base, kind: 'pan', wire: wire?.dataset.wire, cam: { ...this.view.camera } };
  }

  #move(e) {
    const g = this.#gesture;
    const last = this.#pointers.get(e.pointerId);
    if (g?.kind === 'pinch' && last) { this.#pinch(e, last); return; }
    if (last) this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!g) {
      if (this.#pending && e.pointerType === 'mouse') this.#drawDraft(this.#pending, e);
      return;
    }
    if (e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
    if (!g.moved) { this.#clearPending(); this.#release(); }
    g.moved = true;
    const { view, store } = this;

    view.autoFit = false;
    if (g.kind === 'pan') {
      Object.assign(view.camera, { x: g.cam.x + dx, y: g.cam.y + dy });
      view.applyCamera();
    } else if (g.kind === 'wire') {
      this.#drawDraft(g.from, e);
    } else if (g.kind === 'part') {
      const x = snap(g.px + dx / view.camera.k), y = snap(g.py + dy / view.camera.k), p = store.part(g.part);
      if (p && (p.x !== x || p.y !== y)) {
        store.edit(() => { Object.assign(store.part(g.part), { x, y }); }, { merge: `move ${g.part}`, solve: false });
        g.changed = true;
      }
    } else if (g.kind === 'palette' && document.elementFromPoint(e.clientX, e.clientY)?.closest('#canvas')) {
      const at = view.toWorld(e.clientX, e.clientY);
      const id = store.addPart(g.type, at.x, at.y);
      const p = store.part(id);
      // Continue as a normal move of the part just created.
      this.#gesture = { kind: 'part', part: id, id: g.id, x: e.clientX, y: e.clientY, px: p.x, py: p.y, moved: true, changed: true };
    }
  }

  #up(e) {
    this.#pointers.delete(e.pointerId);
    this.#release();
    const g = this.#gesture;
    if (g?.kind === 'pinch') { if (!this.#pointers.size) this.#gesture = null; return; }
    if (!g || g.id !== e.pointerId) return;
    this.#gesture = null;
    const { store, view } = this;

    if (g.kind === 'part') {
      if (g.changed) { store.endMerge(); store.refresh(); }
      else if (!g.moved && this.#pending) return void this.#clearPending();
      else if (!g.moved && store.part(g.part)?.type === 'switch') store.toggleSwitch(g.part);
      store.select(g.part);
    } else if (g.kind === 'wire') {
      if (g.moved) {
        this.#stopDraft();
        const to = this.#endAt(e);
        if (!(to.at && to.at[0] === g.from.at[0] && to.at[1] === g.from.at[1])) store.connect(g.from, to);
      } else this.#tapTerminal(g.from);
    } else if (g.kind === 'pan' && !g.moved) {
      if (this.#pending) {
        const to = this.#endAt(e);
        const from = this.#pending;
        this.#clearPending();
        // Tapping empty space cancels; tapping a wire branches from it.
        if (to.wire) store.connect(from, to);
      } else store.select(g.wire ?? null);
    }
    view.markTerminal(null, 'target');
  }

  #cancel(e) {
    this.#pointers.delete(e.pointerId);
    if (this.#gesture?.id === e.pointerId || !this.#pointers.size) this.#abort();
  }

  #hold(id) { this.#held = id; this.store.press(id, true); }

  #release() {
    if (this.#held) this.store.press(this.#held, false);
    this.#held = null;
  }

  #abort() {
    this.#release();
    if (this.#gesture?.changed) { this.store.endMerge(); this.store.refresh(); }
    this.#gesture = null;
    this.#stopDraft();
  }

  #pinch(e, last) {
    const other = [...this.#pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (!other) return;
    const now = { x: e.clientX, y: e.clientY };
    const before = Math.hypot(last.x - other.x, last.y - other.y), after = Math.hypot(now.x - other.x, now.y - other.y);
    this.view.camera.x += (now.x - last.x) / 2;
    this.view.camera.y += (now.y - last.y) / 2;
    this.view.zoomAt((now.x + other.x) / 2, (now.y + other.y) / 2, after / Math.max(before, 1));
    this.#pointers.set(e.pointerId, now);
  }

  /** What a wire dropped here would connect to: terminal, wire or free point. */
  #endAt(e, except) {
    const at = this.view.toWorld(e.clientX, e.clientY), reach = Math.max(16, 20 / this.view.camera.k);
    let best = null, distance = reach;
    for (const p of this.store.doc.parts) {
      terminalsOf(p).forEach((_, k) => {
        if (except && except[0] === p.id && except[1] === k) return;
        const t = terminalPos(p, k), d = Math.hypot(t.x - at.x, t.y - at.y);
        if (d < distance) { best = { at: [p.id, k], x: t.x, y: t.y, dir: terminalDir(p, k) }; distance = d; }
      });
    }
    if (best) return best;
    for (const [wire, path] of this.view.routes) {
      const n = nearestOn(path, at);
      if (n.d < distance) { best = { wire, x: snap(n.x), y: snap(n.y) }; distance = n.d; }
    }
    return best ?? { x: snap(at.x), y: snap(at.y) };
  }

  #drawDraft(from, e) {
    const p = this.store.part(from.at[0]);
    if (!p) return this.#clearPending();
    const to = this.#endAt(e, from.at), start = terminalPos(p, from.at[1]);
    const moved = start.x !== to.x || start.y !== to.y;
    this.view.showDraft(moved ? pathData(route({ ...start, dir: terminalDir(p, from.at[1]) }, to)) : null);
    this.view.markTerminal(to, 'target');
  }

  #stopDraft() { this.view.showDraft(null); this.view.markTerminal(null, 'target'); }

  #tapTerminal(end) {
    if (!this.#pending) {
      this.#pending = end;
      this.view.markTerminal(end, 'pending');
      return;
    }
    const from = this.#pending;
    this.#clearPending();
    this.store.connect(from, end);
  }

  #clearPending() {
    this.#pending = null;
    this.view.markTerminal(null, 'pending');
    this.#stopDraft();
  }

  #key(e) {
    if (e.target.closest?.('input, textarea, dialog')) return;
    const { store } = this, key = e.key.toLowerCase();
    const done = () => e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') { done(); if (e.shiftKey) store.redo(); else store.undo(); }
      if (key === 'y') { done(); store.redo(); }
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      const terminal = e.target.closest?.('[data-terminal]');
      const part = e.target.closest?.('[data-part]')?.dataset.part;
      const wire = e.target.closest?.('[data-wire]')?.dataset.wire;
      if (terminal) { done(); this.#tapTerminal({ at: [part, Number(terminal.dataset.terminal)] }); }
      else if (part && store.part(part).type === 'button') { done(); if (!e.repeat) this.#hold(part); }
      else if (part) { done(); if (store.part(part).type === 'switch') store.toggleSwitch(part); store.select(part); }
      else if (wire) { done(); store.select(wire); }
      return;
    }
    if (key === 'escape') { this.#clearPending(); store.select(null); return; }
    if (!store.selected) return;
    if (key === 'r') store.rotate(store.selected);
    if (key === 'f') store.flip(store.selected);
    if (key === 'delete' || key === 'backspace') { done(); store.remove(store.selected); }
    const step = { arrowleft: [-20, 0], arrowright: [20, 0], arrowup: [0, -20], arrowdown: [0, 20] }[key];
    if (step && store.part(store.selected)) {
      done();
      const id = store.selected;
      store.edit(() => { const p = store.part(id); p.x += step[0]; p.y += step[1]; }, { merge: `key ${id}` });
    }
  }
}
