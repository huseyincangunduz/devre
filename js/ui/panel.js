import { clean, WIRE_COLORS } from '../editor/view.js';
import { nearestOn, segments } from '../editor/route.js';
import { PARTS } from '../parts/index.js';
import { bands } from '../parts/resistor.js';

const h = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

/** Details and settings of the selected part or wire. */
export class Panel {
  #shown = null;
  #syncs = [];

  constructor(root, store, view, i18n) { Object.assign(this, { root, store, view, i18n }); }

  update(force = false) {
    const { store } = this, id = store.selected;
    const target = id && (store.part(id) ?? store.wire(id));
    this.root.hidden = !target;
    if (!target) { this.#shown = null; return; }
    // Rebuild only for another target, so a slider being dragged survives.
    const key = `${id} ${target.type} ${this.i18n.lang} ${!!target.props?.burned}`;
    if (force || key !== this.#shown) { this.#build(target); this.#shown = key; }
    this.#syncs.forEach((fn) => fn());
  }

  #build(target) {
    const { store, i18n, root } = this, { id } = target;
    const t = (k) => i18n.t(k), type = target.type ?? 'wire', def = PARTS[type];
    this.#syncs = [];
    const close = h('button', { className: 'close', textContent: '×', onclick: () => store.select(null) });
    close.setAttribute('aria-label', t('close'));
    const actions = h('div', { className: 'actions' },
      def?.box && button(t('rotate'), () => store.rotate(id)),
      def?.box && button(t('flip'), () => store.flip(id)),
      type === 'wire' && button(t('addJunction'), () => this.#split(id)),
      target.props?.burned && button(t('repair'), () => store.edit(() => { delete store.part(id).props.burned; }), 'primary'),
      button(t('delete'), () => store.remove(id), 'danger'));
    root.replaceChildren(
      h('header', {}, h('h2', { textContent: t(`part.${type}`) }), close),
      this.#readings(id, type),
      ...(def?.controls ?? []).map((c) => this.#control(id, type, c)),
      ...(type === 'wire' ? [this.#wireColors(id)] : []),
      h('p', { className: 'about', textContent: t(`about.${type}`) }),
      actions,
    );
  }

  #readings(id, type) {
    const { store, i18n } = this;
    const rows = type === 'junction' ? [] : type === 'wire' ? ['A'] : ['V', 'A', 'W'];
    const list = h('dl', { className: 'readings' });
    for (const unit of rows) {
      const dd = h('dd');
      list.append(h('div', {}, h('dt', { textContent: i18n.t(`unit.${unit}`) }), dd));
      this.#syncs.push(() => {
        const r = store.result.parts.get(id) ?? store.result.wires.get(id);
        if (!r) return;
        const n = { V: r.v, A: r.i, W: r.p }[unit];
        dd.textContent = n === null ? '–' : i18n.value(unit === 'V' && Math.abs(n) < 1e-3 ? 0 : clean(Math.abs(n)), unit);
      });
    }
    return list;
  }

  #control(id, type, c) {
    const { store, i18n } = this;
    const props = () => store.part(id)?.props ?? {};
    const set = (value, merge) => store.edit(() => { store.part(id).props[c.prop] = value; }, { merge });
    const group = h('fieldset', {}, h('legend', { textContent: i18n.t(`prop.${type}`) }));
    const choice = (value, node) => {
      node.type = 'button';
      node.onclick = () => set(value);
      this.#syncs.push(() => node.setAttribute('aria-pressed', props()[c.prop] === value));
      return node;
    };

    if (c.kind === 'toggle') {
      group.append(h('div', { className: 'chips' },
        choice(false, h('button', { textContent: i18n.t('open') })), choice(true, h('button', { textContent: i18n.t('closed') }))));
    }
    if (c.kind === 'swatches') {
      group.append(h('div', { className: 'chips' }, ...c.values.map(([k, hex]) => choice(k, swatch(hex, i18n.t(`color.${k}`))))));
    }
    if (c.kind === 'range') {
      const input = h('input', { type: 'range', min: c.min, max: c.max, step: c.step });
      const out = h('output');
      input.setAttribute('aria-label', i18n.t(`prop.${type}`));
      input.oninput = () => set(Number(input.value), `range ${id}`);
      input.onchange = () => store.endMerge();
      this.#syncs.push(() => { input.value = props()[c.prop]; out.textContent = i18n.value(props()[c.prop], c.unit); });
      group.append(h('div', { className: 'range' }, input, out));
    }
    if (c.kind === 'presets') {
      const input = h('input', { type: 'number', min: c.min, max: c.max, step: 'any', inputMode: 'decimal' });
      input.setAttribute('aria-label', `${i18n.t('custom')} (${c.unit})`);
      input.onchange = () => {
        const n = Number(input.value);
        if (input.value && Number.isFinite(n)) set(Math.min(c.max, Math.max(c.min, n)));
        else input.value = props()[c.prop];
      };
      this.#syncs.push(() => { if (document.activeElement !== input) input.value = props()[c.prop]; });
      group.append(
        h('div', { className: 'chips' }, ...c.values.map((v) => choice(v, h('button', { textContent: i18n.value(v, c.unit) })))),
        h('label', { className: 'custom' }, i18n.t('custom'), input, c.unit));
    }
    if (type === 'resistor') {
      const code = h('p', { className: 'about' });
      this.#syncs.push(() => {
        const names = props().r ? bands(props().r).map((b) => i18n.t(`color.${b}`)).join(', ') : '';
        code.textContent = `${i18n.t('bands')}: ${names}`;
      });
      group.append(code);
    }
    return group;
  }

  #wireColors(id) {
    const { store, i18n } = this;
    return h('fieldset', {}, h('legend', { textContent: i18n.t('prop.wire') }),
      h('div', { className: 'chips' }, ...Object.entries(WIRE_COLORS).map(([k, hex]) => {
        const b = swatch(hex, i18n.t(`color.${k}`));
        b.onclick = () => store.edit(() => { store.wire(id).color = k; });
        this.#syncs.push(() => b.setAttribute('aria-pressed', store.wire(id)?.color === k));
        return b;
      })));
  }

  /** Puts the new corner in the middle of the wire's longest segment. */
  #split(id) {
    const path = this.view.routes.get(id);
    const length = ([a, b]) => Math.hypot(a.x - b.x, a.y - b.y);
    const [a, b] = segments(path).sort((p, q) => length(q) - length(p))[0];
    const { x, y } = nearestOn(path, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    this.store.select(this.store.splitWire(id, { x, y }));
  }
}

const button = (textContent, onclick, className = '') => h('button', { type: 'button', textContent, onclick, className });

function swatch(hex, name) {
  const b = h('button', { type: 'button', className: 'swatch', title: name });
  b.style.setProperty('--swatch', hex);
  b.setAttribute('aria-label', name);
  return b;
}
