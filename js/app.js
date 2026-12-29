import { Input } from './editor/input.js';
import { decode, isShared } from './editor/share.js';
import { Store } from './editor/store.js';
import { el, View } from './editor/view.js';
import { EXAMPLES } from './lessons/examples.js';
import { PALETTE, PARTS } from './parts/index.js';
import { LED_COLORS } from './parts/led.js';
import { I18n } from './ui/i18n.js';
import { Missions } from './ui/missions.js';
import { Panel } from './ui/panel.js';
import { installShareDialog } from './ui/share-dialog.js';
import { installTooltips } from './ui/tooltip.js';

const $ = (s) => document.querySelector(s);
const svg = $('#canvas');

for (const hex of [...Object.values(LED_COLORS).map((c) => c.hex), '#ffd25e']) {
  const g = el('radialGradient', { id: `glow-${hex.slice(1)}` }, svg.querySelector('defs'));
  for (const [offset, opacity] of [[0, 0.95], [0.25, 0.55], [0.6, 0.15], [1, 0]]) {
    el('stop', { offset, 'stop-color': hex, 'stop-opacity': opacity }, g);
  }
}

const i18n = new I18n();
const store = new Store();
const view = new View(svg, store, i18n);
const input = new Input(view, store);
const panel = new Panel($('#panel'), store, view, i18n);
const missions = new Missions({ bar: $('#mission'), list: $('#mission-list'), dialog: $('#missions'), store, view, i18n });

view.options.flow = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function buildPalette() {
  $('#palette').replaceChildren(...PALETTE.map((type) => {
    const b = document.createElement('button');
    const { x, y, w, h } = PARTS[type].box;
    b.type = 'button';
    b.innerHTML = `<svg viewBox="${x - 14} ${y - 4} ${w + 28} ${h + 8}" aria-hidden="true">${PARTS[type].draw(PARTS[type].defaults, i18n)}</svg><span></span>`;
    b.querySelector('span').textContent = i18n.t(`part.${type}`);
    b.setAttribute('aria-label', i18n.t(`part.${type}`));
    let before = 0;
    b.addEventListener('pointerdown', (e) => { before = store.doc.parts.length; input.startPalette(e, type); });
    // A drag has already placed its part; keyboard clicks have detail 0.
    b.addEventListener('click', (e) => {
      if (!e.detail || store.doc.parts.length === before) input.addAtCenter(type);
    });
    return b;
  }));
}

/** Message about a link, shown above the tips until the next edit. */
let notice = null;
/** True while a circuit from a link is shown unedited. */
let viewing = false;

function showTips() {
  const tips = store.result.tips.slice(0, 3);
  if (notice) tips.unshift(notice);
  $('#tips').replaceChildren(...tips.map(({ level, code, id }) => {
    const n = document.createElement(id ? 'button' : 'p');
    n.className = `tip ${level}`;
    n.textContent = i18n.t(`tip.${code}`);
    if (id) { n.type = 'button'; n.onclick = () => { store.select(id); view.reveal(id); }; }
    return n;
  }));
}

/** Example part names are texts too, so they follow the chosen language. */
function withNames(doc, key, named) {
  const copy = structuredClone(doc);
  for (const id of named) copy.parts.find((p) => p.id === id).props.name = i18n.t(`example.${key}.${id}`);
  return copy;
}

function buildExamples() {
  const previous = store.previous();
  const cards = previous ? [{ key: 'previous', doc: previous }, ...EXAMPLES] : EXAMPLES;
  $('#example-list').replaceChildren(...cards.map(({ key, doc, named = [] }) => {
    const b = document.createElement('button');
    b.type = 'button';
    const title = document.createElement('strong'), text = document.createElement('span');
    title.textContent = i18n.t(`example.${key}`);
    text.textContent = i18n.t(`example.${key}.text`);
    b.append(title, text);
    b.onclick = () => { $('#examples').close(); missions.stop(); store.replace(withNames(doc, key, named)); view.fit(); };
    return b;
  }));
}

function showToggles() {
  for (const key of ['values', 'flow']) $(`#toggle-${key}`).setAttribute('aria-pressed', view.options[key]);
}

function translate() {
  i18n.apply();
  document.title = i18n.t('title');
  buildPalette();
  buildExamples();
  missions.render();
}

store.subscribe((change) => {
  view.update(change);
  // The link no longer describes the circuit once it is edited.
  if (!store.shared && isShared(location.hash)) history.replaceState(null, '', location.pathname + location.search);
  if (viewing && !store.shared) { viewing = false; missions.settle(); }
  if (notice?.edits !== store.edits) notice = null;
  if (change.moving) return;
  panel.update();
  showTips();
  missions.check();
  $('#undo').disabled = !store.canUndo;
  $('#redo').disabled = !store.canRedo;
  $('#clear').disabled = $('#open-share').disabled = !store.doc.parts.length;
});

$('#undo').onclick = () => store.undo();
$('#redo').onclick = () => store.redo();
$('#clear').onclick = () => store.replace({ parts: [], wires: [] });
$('#fit').onclick = () => view.fit();
$('#lang').onclick = () => { i18n.set(i18n.lang === 'tr' ? 'en' : 'tr'); translate(); store.emit(); };
for (const key of ['values', 'flow']) {
  $(`#toggle-${key}`).onclick = () => { view.options[key] = !view.options[key]; showToggles(); store.emit(); };
}
for (const name of ['missions', 'help']) $(`#open-${name}`).onclick = () => $(`#${name}`).showModal();
$('#open-examples').onclick = () => { buildExamples(); $('#examples').showModal(); };
installShareDialog({ dialog: $('#share'), opener: $('#open-share'), store, i18n });
document.querySelectorAll('dialog').forEach((d) => {
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('.close')) d.close(); });
});

installTooltips();
translate();
showToggles();

/** Opens the circuit in the address bar; false when there is none to show. */
async function openLink() {
  if (!isShared(location.hash)) return false;
  const doc = await decode(location.hash);
  if (!doc) { notice = { level: 'warn', code: 'badLink', edits: store.edits }; return false; }
  notice = { level: 'info', code: 'shared', edits: store.edits };
  viewing = true;
  missions.pause();
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  store.openShared(doc);
  view.fit();
  return true;
}

function openOwn() {
  if (!store.restore()) { store.doc = structuredClone(EXAMPLES[0].doc); store.refresh(); }
  view.fit();
}

if (!await openLink()) openOwn();
// A link pasted into an already open tab only changes the hash.
window.addEventListener('hashchange', async () => {
  if (isShared(location.hash) && !await openLink()) store.emit();
});

new ResizeObserver(() => {
  if (view.autoFit) view.fit();
  else if (store.selected) view.reveal(store.selected);
}).observe(svg);
