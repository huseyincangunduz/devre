import { cleanText, NAME_CHARS, NOTE_CHARS, WIRE_COLORS } from '../editor/document.js';
import { clean } from '../editor/view.js';
import { nearestOn, segments } from '../editor/route.js';
import { GATES } from '../parts/gate.js';
import { PARTS, terminalsOf } from '../parts/index.js';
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
  /** Explanations start folded on phones; after that the user's choice sticks. */
  #explain = !matchMedia('(max-width: 760px)').matches;

  constructor(root, store, view, i18n) { Object.assign(this, { root, store, view, i18n }); }

  update(force = false) {
    const { store } = this, id = store.selected;
    const target = id && (store.part(id) ?? store.wire(id));
    this.root.hidden = !target;
    if (!target) { this.#shown = null; return; }
    // Rebuild only for another target, so a slider being dragged survives.
    const key = `${id} ${target.type} ${this.i18n.lang} ${!!target.props?.burned}`;
    const fresh = force || key !== this.#shown;
    if (fresh) { this.#build(target); this.#shown = key; }
    this.#syncs.forEach((fn) => fn());
    // An empty note is there to be written on.
    if (fresh && target.type === 'label' && !target.props.name) this.root.querySelector('textarea').focus();
    // Phones scroll the presets sideways; bring the chosen one into view.
    const chips = this.root.querySelector('.chips'), chosen = chips?.querySelector('[aria-pressed="true"]');
    if (chosen) chips.scrollLeft = chosen.offsetLeft - chips.offsetLeft - (chips.clientWidth - chosen.offsetWidth) / 2;
  }

  #build(target) {
    const { store, i18n, root } = this, { id } = target;
    const t = (k) => i18n.t(k), type = target.type ?? 'wire', def = PARTS[type];
    this.#syncs = [];
    const close = h('button', { className: 'close', textContent: '×', onclick: () => store.select(null) });
    close.setAttribute('aria-label', t('close'));
    const actions = h('div', { className: 'actions' },
      def?.box && !def.note && button(t('rotate'), () => store.rotate(id)),
      def?.box && terminalsOf(target).length === 2 && button(t('flip'), () => store.flip(id)),
      type === 'wire' && button(t('addJunction'), () => this.#split(id)),
      target.props?.burned && button(t('repair'), () => store.edit(() => { delete store.part(id).props.burned; }), 'primary'),
      button(t('delete'), () => store.remove(id), 'danger'));
    const about = this.#about(id, type);
    const title = h('h2');
    const naming = def?.box && this.#naming(id, def.note);
    this.#syncs.push(() => {
      const name = !def?.note && store.part(id)?.props.name;
      title.replaceChildren(name || t(`part.${type}`), ...(name ? [h('small', { textContent: t(`part.${type}`) })] : []));
    });
    root.replaceChildren(...[
      h('header', {}, title, naming?.toggle, about.toggle, close),
      naming?.row,
      about.text,
      this.#readings(id, type),
      type === 'gate' && this.#truthTable(id),
      ...(def?.controls ?? []).map((c) => this.#control(id, type, c)),
      ...(type === 'wire' ? [this.#wireColors(id)] : []),
      actions,
    ].filter(Boolean));
  }

  #readings(id, type) {
    const { store, i18n } = this;
    const rows = type === 'junction' || type === 'label' ? [] : type === 'wire' ? ['A'] : type === 'gate' ? ['V', 'A'] : ['V', 'A', 'W'];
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
    if (c.kind === 'choice') {
      group.append(h('div', { className: 'chips kinds' }, ...c.values.map((v) => choice(v, h('button', { textContent: v.toUpperCase() })))));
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
        h('label', { className: 'custom' }, h('span', { textContent: i18n.t('custom') }), input, c.unit));
    }
    return group;
  }

  /** Field for a part's name, folded behind a pencil; always open for notes. */
  #naming(id, note) {
    const { store, i18n } = this;
    const field = h(note ? 'textarea' : 'input', { maxLength: note ? NOTE_CHARS : NAME_CHARS, placeholder: i18n.t(note ? 'notePlaceholder' : 'namePlaceholder') });
    if (note) field.rows = 3; else field.type = 'text';
    field.setAttribute('aria-label', i18n.t(note ? 'noteText' : 'name'));
    const row = h('div', { className: 'naming', hidden: !note }, field);
    field.oninput = () => store.rename(id, cleanText(field.value, note));
    field.onblur = () => store.endMerge();
    field.onkeydown = (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !note)) { field.blur(); if (!note) row.hidden = true; }
    };
    this.#syncs.push(() => { if (document.activeElement !== field) field.value = store.part(id)?.props.name ?? ''; });
    const toggle = note ? null : h('button', { type: 'button', className: 'rename' });
    if (toggle) {
      toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg>';
      toggle.setAttribute('aria-label', i18n.t('rename'));
      toggle.onclick = () => { row.hidden = !row.hidden; if (!row.hidden) field.focus(); };
    }
    return { row, toggle };
  }

  /** One column per input combination; the current one is highlighted. */
  #truthTable(id) {
    const { store, i18n } = this, table = h('table', { className: 'truth' });
    table.setAttribute('aria-label', i18n.t('truthTable'));
    this.#syncs.push(() => {
      const p = store.part(id), r = store.result.parts.get(id);
      if (!p || !r?.inputs) return;
      const { kind } = p.props;
      const cases = kind === 'not' ? [[false], [true]] : [[false, false], [false, true], [true, false], [true, true]];
      const now = r.next === null ? -1 : cases.findIndex((c) => c.every((x, k) => x === r.inputs[k]));
      const row = (name, value) => h('tr', {}, h('th', { textContent: name, scope: 'row' }),
        ...cases.map((c, k) => h('td', { textContent: Number(value(c)), className: k === now ? 'now' : '' })));
      table.replaceChildren(h('tbody', {}, ...cases[0].map((_, k) => row('AB'[k], (c) => c[k])), row('Q', (c) => GATES[kind](...c))));
    });
    return table;
  }

  /** Returns the explanation and the button that folds it. */
  #about(id, type) {
    const { store, i18n } = this;
    const text = h('div', { className: 'about', id: 'about' }, h('p', { textContent: i18n.t(`about.${type}`) }));
    if (type === 'resistor') {
      const code = h('p');
      this.#syncs.push(() => {
        const r = store.part(id)?.props.r;
        if (r) code.textContent = `${i18n.t('bands')}: ${bands(r).map((b) => i18n.t(`color.${b}`)).join(', ')}`;
      });
      text.append(code);
    }
    if (type === 'gate') {
      const rule = h('p');
      this.#syncs.push(() => { rule.textContent = i18n.t(`gate.${store.part(id)?.props.kind}`); });
      text.prepend(rule);
    }
    const toggle = h('button', { type: 'button', className: 'what', textContent: i18n.t('whatIsThis') });
    toggle.setAttribute('aria-controls', 'about');
    const show = () => { text.hidden = !this.#explain; toggle.setAttribute('aria-expanded', this.#explain); };
    toggle.onclick = () => { this.#explain = !this.#explain; show(); };
    show();
    return { text, toggle };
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
  const b = h('button', { type: 'button', className: 'swatch' });
  b.style.setProperty('--swatch', hex);
  b.setAttribute('aria-label', name);
  return b;
}
