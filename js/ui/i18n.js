import tr from '../../lang/tr.js';
import en from '../../lang/en.js';

const LANGS = { tr, en };
const PREFIXES = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ']];

export class I18n {
  constructor() {
    let saved = null;
    try { saved = localStorage.getItem('devre.lang'); } catch { /* storage blocked */ }
    this.set(LANGS[saved] ? saved : navigator.language?.startsWith('tr') ? 'tr' : 'en', false);
  }

  set(lang, save = true) {
    this.lang = lang;
    this.number = new Intl.NumberFormat(lang, { maximumSignificantDigits: 3, useGrouping: false });
    document.documentElement.lang = lang;
    if (save) try { localStorage.setItem('devre.lang', lang); } catch { /* storage blocked */ }
  }

  t(key) { return LANGS[this.lang][key] ?? key; }

  /** 0.0147, 'A' → "14,7 mA" */
  value(n, unit) {
    const small = unit === 'V' || unit === 'Ω' ? 1 : 1e-6;
    // Rounding first keeps 999.9 mA from showing as "1000 mA".
    const r = Number(n.toPrecision(3)), size = Math.abs(r);
    const [scale, prefix] = PREFIXES.find(([s]) => size >= s && s >= small && (unit !== 'V' || s === 1))
      ?? (size === 0 || small === 1 ? [1, ''] : [1e-6, 'µ']);
    return `${this.number.format(r / scale)} ${prefix}${unit}`;
  }

  /** Fills every element that carries data-t / data-t-label. */
  apply(root = document) {
    root.querySelectorAll('[data-t]').forEach((n) => { n.textContent = this.t(n.dataset.t); });
    root.querySelectorAll('[data-t-label]').forEach((n) => {
      n.setAttribute('aria-label', this.t(n.dataset.tLabel));
      n.title = this.t(n.dataset.tLabel);
    });
  }
}
