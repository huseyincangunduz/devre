import { MIN_AMPS } from '../engine/limits.js';
import { PARTS, partBox, terminalDir, terminalPos, terminalsOf } from '../parts/index.js';
import { wrap } from '../parts/label.js';
import { WIRE_COLORS } from './document.js';
import { pathData, routeAll } from './route.js';

const NS = 'http://www.w3.org/2000/svg';
const DOT_GAP = 22;

export const el = (name, attrs = {}, parent) => {
  const node = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
};

/** Draws the document into the SVG, keeping elements so focus survives updates. */
export class View {
  camera = { x: 0, y: 0, k: 1 };
  /** True until the user moves the view or edits; the fit then follows resizes. */
  autoFit = false;
  options = { values: true, flow: true };
  routes = new Map();
  #parts = new Map();
  #wires = new Map();
  #lastFrame = 0;
  #still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(svg, store, i18n) {
    Object.assign(this, { svg, store, i18n });
    this.grid = svg.querySelector('#grid');
    this.world = el('g', {}, svg);
    this.wireLayer = el('g', {}, this.world);
    this.partLayer = el('g', {}, this.world);
    this.labelLayer = el('g', { class: 'labels', 'aria-hidden': 'true' }, this.world);
    this.draft = el('path', { class: 'draft', hidden: '' }, this.world);
    requestAnimationFrame((t) => this.#animate(t));
  }

  toWorld(clientX, clientY) {
    const r = this.svg.getBoundingClientRect();
    return { x: (clientX - r.left - this.camera.x) / this.camera.k, y: (clientY - r.top - this.camera.y) / this.camera.k };
  }

  applyCamera() {
    const { x, y, k } = this.camera;
    this.world.setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
    this.grid.setAttribute('patternTransform', `translate(${x} ${y}) scale(${k})`);
  }

  zoomAt(clientX, clientY, factor) {
    const c = this.camera, r = this.svg.getBoundingClientRect();
    const k = Math.min(2.5, Math.max(0.3, c.k * factor)), f = k / c.k;
    const px = clientX - r.left, py = clientY - r.top;
    this.autoFit = false;
    this.camera = { x: px - (px - c.x) * f, y: py - (py - c.y) * f, k };
    this.applyCamera();
  }

  fit() {
    this.autoFit = true;
    const { width, height } = this.svg.getBoundingClientRect();
    // Room for the tip above, the buttons below, and values written beside upright parts.
    const top = 44, bottom = 40, valueWidth = 70;
    const beside = (p) => {
      const b = partBox(p), { note, measure, hideReading } = PARTS[p.type];
      if (!b || note) return null;
      const name = (p.props.name?.length ?? 0) * 7.5;
      if (p.rot % 2 || measure) return { ...b, x2: b.x2 + Math.max(name, hideReading ? 0 : valueWidth) };
      return name ? { x1: p.x - name / 2, x2: p.x + name / 2, y1: b.y1 - 20, y2: b.y2 } : null;
    };
    const boxes = this.store.doc.parts.flatMap((p) => [partBox(p), beside(p), ...terminalsOf(p).map((_, k) => {
      const { x, y } = terminalPos(p, k);
      return { x1: x, y1: y, x2: x, y2: y };
    })]).filter(Boolean);
    const b = boxes.length ? {
      x1: Math.min(...boxes.map((o) => o.x1)) - 50, y1: Math.min(...boxes.map((o) => o.y1)) - 40,
      x2: Math.max(...boxes.map((o) => o.x2)) + 50, y2: Math.max(...boxes.map((o) => o.y2)) + 60,
    } : { x1: -200, y1: -150, x2: 200, y2: 150 };
    const k = Math.min(1.5, Math.max(0.3, Math.min(width / (b.x2 - b.x1), (height - top - bottom) / (b.y2 - b.y1))));
    this.camera = { k, x: width / 2 - (k * (b.x1 + b.x2)) / 2, y: (height + top - bottom) / 2 - (k * (b.y1 + b.y2)) / 2 };
    this.applyCamera();
  }

  /** Pans just enough to keep a part visible, e.g. after the panel opened. */
  reveal(id) {
    const p = this.store.part(id);
    if (!p) return;
    const { width, height } = this.svg.getBoundingClientRect(), c = this.camera, pad = 70 * c.k;
    // The buttons floating over the bottom edge need room too.
    const floating = 56;
    const keep = (at, size) => (at < pad ? pad - at : at > size - pad ? size - pad - at : 0);
    c.x += keep(p.x * c.k + c.x, width);
    c.y += keep(p.y * c.k + c.y, height - floating);
    this.applyCamera();
  }

  update({ burned = [] } = {}) {
    const { doc, result, selected } = this.store;
    this.routes = routeAll(doc);

    sync(this.#wires, doc.wires, (w) => this.#createWire(w));
    for (const w of doc.wires) {
      const node = this.#wires.get(w.id), d = pathData(this.routes.get(w.id));
      for (const p of [node.hit, node.base, node.color, node.flow]) p.setAttribute('d', d);
      node.color.setAttribute('stroke', WIRE_COLORS[w.color] ?? WIRE_COLORS.orange);
      node.g.classList.toggle('selected', w.id === selected);
      node.amps = result.wires.get(w.id)?.i ?? 0;
      node.g.setAttribute('aria-label', `${this.i18n.t('part.wire')}, ${this.i18n.value(clean(Math.abs(node.amps)), 'A')}`);
      node.flow.toggleAttribute('hidden', !this.options.flow || Math.abs(node.amps) < MIN_AMPS);
    }

    const alerts = new Map(result.tips.filter((t) => t.id && t.level !== 'info').map((t) => [t.id, t.level]));
    sync(this.#parts, doc.parts, (p) => this.#createPart(p));
    for (const p of doc.parts) this.#drawPart(p, this.#parts.get(p.id), selected, alerts.get(p.id));
    for (const id of burned) this.#smoke(this.store.part(id));
  }

  #createWire(w) {
    const g = el('g', { class: 'wire', 'data-wire': w.id, tabindex: 0, role: 'button' }, this.wireLayer);
    const [hit, base, color, flow] = ['wire-hit', 'wire-base', 'wire-color', 'wire-flow'].map((c) => el('path', { class: c }, g));
    return { g, hit, base, color, flow, amps: 0, offset: 0, remove: () => g.remove() };
  }

  #createPart(p) {
    const def = PARTS[p.type];
    const g = el('g', { class: `part ${p.type}`, 'data-part': p.id }, this.partLayer);
    if (def.box) { g.setAttribute('tabindex', 0); g.setAttribute('role', 'button'); }
    const glow = def.light && el('circle', { class: 'glow', r: 95, cy: def === PARTS.bulb ? -5 : 0 }, g);
    const body = el('g', { class: 'body' }, g);
    const b = def.box;
    if (b) el('rect', { class: 'part-hit', x: b.x - 6, y: b.y - 6, width: b.w + 12, height: b.h + 12, rx: 10 }, g);
    const terminals = terminalsOf(p).map((t, k) => {
      const c = el('g', { class: 'terminal', 'data-terminal': k, transform: `translate(${t.x} ${t.y})`, tabindex: 0, role: 'button' }, g);
      el('circle', { class: 'terminal-hit', r: 17 }, c);
      el('circle', { class: 'terminal-dot', r: def.box ? 6 : 5 }, c);
      return c;
    });
    const signs = terminalsOf(p).map((t) => t.sign && Object.assign(el('text', { class: 'sign' }, this.labelLayer), { textContent: t.sign }));
    const label = el('text', { class: 'reading' }, this.labelLayer);
    const name = el('text', { class: 'reading name' }, this.labelLayer);
    return { g, glow, body, terminals, signs, label, name, drawn: '', remove: () => [g, label, name, ...signs].forEach((n) => n?.remove()) };
  }

  #drawPart(p, node, selected, alert) {
    const def = PARTS[p.type], pins = terminalsOf(p), r = this.store.result.parts.get(p.id), { i18n } = this;
    node.g.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${p.rot * 90})`);
    node.g.classList.toggle('selected', p.id === selected);
    node.g.dataset.alert = alert ?? '';
    if (def.note) return this.#drawNote(p, node);
    const html = def.draw(p.props, i18n);
    if (html !== node.drawn) node.body.innerHTML = node.drawn = html;

    if (node.glow && r) {
      const { color, level } = def.light(p.props, r);
      node.glow.setAttribute('fill', `url(#glow-${color.slice(1)})`);
      node.glow.style.opacity = level;
      node.g.style.setProperty('--lit', level);
    }
    node.spin = (r && def.spin?.(p.props, r)) || 0;
    node.terminals.forEach((t, k) => t.setAttribute('aria-label',
      `${i18n.t(`part.${p.type}`)}, ${i18n.t('terminal')} ${pins[k].sign ?? k + 1}`));
    node.terminals.forEach((t, k) => t.setAttribute('transform', `translate(${pins[k].x} ${pins[k].y})`));
    if (!def.box) return;

    const upright = p.rot % 2 === 1;
    pins.forEach((_, k) => {
      if (!node.signs[k]) return;
      const at = terminalPos(p, k), dir = terminalDir(p, k);
      // Beside the lead, clear of a wire leaving the terminal.
      node.signs[k].setAttribute('x', dir.y ? at.x + 14 : at.x - 10 * dir.x);
      node.signs[k].setAttribute('y', dir.y ? at.y + 5 - 10 * dir.y : at.y - 11);
    });
    const box = partBox(p), text = !r ? '' : def.measure ? `Q = ${Number(p.props.out === true)}` : reading(r, i18n);
    node.g.setAttribute('aria-label', `${[p.props.name, i18n.t(`part.${p.type}`), text].filter(Boolean).join(', ')}`);
    this.#placeName(p, node, box, upright);
    node.label.textContent = text;
    node.label.toggleAttribute('hidden', !this.options.values || Boolean(def.hideReading));
    node.label.setAttribute('x', upright ? box.x2 + 10 : p.x);
    node.label.setAttribute('y', upright ? p.y + 5 : box.y2 + 19);
    node.label.setAttribute('text-anchor', upright ? 'start' : 'middle');
  }

  /** Above the part, or beside it when upright or when a gate's + is on top. */
  #placeName(p, { name }, box, upright) {
    const side = upright || PARTS[p.type].measure;
    name.textContent = p.props.name ?? '';
    name.setAttribute('x', upright ? box.x2 + 10 : side ? p.x + 28 : p.x);
    name.setAttribute('y', upright ? p.y - 14 : side ? p.y - 32 : box.y1 - 8);
    name.setAttribute('text-anchor', side ? 'start' : 'middle');
  }

  /** Notes are built from text nodes: their content can come from a link. */
  #drawNote(p, node) {
    const { lineHeight } = PARTS.label, text = p.props.name || this.i18n.t('part.label'), lines = wrap(text);
    if (text !== node.drawn) {
      node.drawn = text;
      const paper = el('rect', { class: 'note-paper', rx: 7 });
      const body = el('text', { class: 'note-text' });
      lines.forEach((line, k) => { el('tspan', { x: 0, y: (k - (lines.length - 1) / 2) * lineHeight + 5 }, body).textContent = line; });
      node.body.replaceChildren(paper, body);
      const w = Math.max(40, body.getComputedTextLength ? Math.max(...[...body.children].map((t) => t.getComputedTextLength())) : 0) + 24;
      const h = lines.length * lineHeight + 16;
      for (const [rect, pad] of [[paper, 0], [node.g.querySelector('.part-hit'), 4]]) {
        for (const [k, v] of Object.entries({ x: -w / 2 - pad, y: -h / 2 - pad, width: w + 2 * pad, height: h + 2 * pad })) rect.setAttribute(k, v);
      }
    }
    node.g.classList.toggle('blank', !p.props.name);
    node.g.setAttribute('aria-label', `${this.i18n.t('part.label')}: ${p.props.name ?? ''}`);
  }

  showDraft(d) { this.draft.toggleAttribute('hidden', !d); if (d) this.draft.setAttribute('d', d); }

  markTerminal(end, name) {
    this.svg.querySelectorAll(`.terminal.${name}`).forEach((n) => n.classList.remove(name));
    if (end?.at) this.#parts.get(end.at[0])?.terminals[end.at[1]].classList.add(name);
  }

  #smoke(p) {
    const g = el('g', { class: 'smoke', transform: `translate(${p.x} ${p.y})` }, this.world);
    for (let k = 0; k < 5; k++) el('circle', { r: 9, cx: (k - 2) * 7, style: `animation-delay:${k * 90}ms` }, g);
    setTimeout(() => g.remove(), 1800);
  }

  #animate(now) {
    const dt = Math.min(0.05, (now - this.#lastFrame) / 1000);
    this.#lastFrame = now;
    if (this.options.flow) {
      for (const n of this.#wires.values()) {
        const amps = Math.abs(n.amps);
        if (amps < MIN_AMPS) continue;
        // Logarithmic, so both 1 mA and 1 A stay readable.
        const speed = Math.min(170, Math.max(8, 44 + 38 * Math.log10(amps / 1e-3)));
        n.offset = (n.offset - Math.sign(n.amps) * speed * dt) % DOT_GAP;
        n.flow.setAttribute('stroke-dashoffset', n.offset);
      }
    }
    if (!this.#still) {
      for (const n of this.#parts.values()) {
        if (!n.spin) continue;
        n.angle = ((n.angle ?? 0) + n.spin * 360 * dt) % 360;
        n.body.querySelector('.rotor').setAttribute('transform', `rotate(${n.angle})`);
      }
    }
    requestAnimationFrame((t) => this.#animate(t));
  }
}

export const clean = (n) => (Math.abs(n) < MIN_AMPS ? 0 : n);

export function reading(r, i18n) {
  const volts = r.v === null ? '– V' : i18n.value(Math.abs(r.v) < 1e-3 ? 0 : Math.abs(r.v), 'V');
  return `${volts} · ${i18n.value(clean(Math.abs(r.i)), 'A')}`;
}

function sync(nodes, items, create) {
  const ids = new Set(items.map((o) => o.id));
  for (const [id, node] of nodes) if (!ids.has(id)) { node.remove(); nodes.delete(id); }
  // Loading another circuit can reuse an id for a different part type.
  for (const o of items) {
    const shape = o.type && `${o.type} ${terminalsOf(o).length}`;
    if (nodes.has(o.id) && nodes.get(o.id).shape !== shape) { nodes.get(o.id).remove(); nodes.delete(o.id); }
    if (!nodes.has(o.id)) nodes.set(o.id, Object.assign(create(o), { shape }));
  }
}
