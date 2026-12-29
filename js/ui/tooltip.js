const HOLD_MS = 400;
const HOVER_MS = 350;
const SLOP = 8;

/**
 * Names icon-only buttons: on hover, keyboard focus, or a long press on touch.
 * The name comes from aria-label. A long press only shows it, without clicking.
 */
export function installTooltips() {
  const tip = document.createElement('div');
  tip.id = 'tooltip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  let timer = 0, target = null, start = null, held = false;

  const hide = () => { clearTimeout(timer); target = null; tip.hidden = true; };
  const find = (e) => {
    const b = e.target.closest?.('button[aria-label]');
    const label = b?.querySelector('span');
    return b && !(label && label.offsetWidth) ? b : null;
  };
  const show = () => {
    if (!target?.isConnected) return hide();
    // Inside an open dialog only the dialog's own children are on top.
    (target.closest('dialog') ?? document.body).append(tip);
    tip.textContent = target.getAttribute('aria-label');
    tip.hidden = false;
    const r = target.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = tip;
    const above = r.top - h - 10;
    tip.style.left = `${Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${above > 4 ? above : r.bottom + 10}px`;
  };
  const arm = (button, delay, then) => {
    hide();
    target = button;
    timer = setTimeout(() => { show(); then?.(); }, delay);
  };

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const b = find(e);
    if (b !== target) { if (b) arm(b, HOVER_MS); else hide(); }
  });
  document.addEventListener('pointerdown', (e) => {
    hide();
    held = false;
    const b = e.pointerType === 'mouse' ? null : find(e);
    start = { x: e.clientX, y: e.clientY };
    if (b) arm(b, HOLD_MS, () => { held = true; });
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' && target && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) hide();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (e) => { if (e.pointerType !== 'mouse') hide(); });
  }
  document.documentElement.addEventListener('pointerleave', hide);
  document.addEventListener('click', (e) => {
    // detail is 0 for keyboard clicks, which never follow a long press.
    if (held && e.detail) { e.preventDefault(); e.stopPropagation(); }
    held = false;
  }, true);
  // Android opens a menu on long press, which would cancel a drag that follows.
  document.addEventListener('contextmenu', (e) => { if (find(e)) e.preventDefault(); });
  document.addEventListener('focusin', (e) => {
    const b = find(e);
    if (b?.matches(':focus-visible')) arm(b, 0);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
