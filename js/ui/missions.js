import { MISSIONS } from '../lessons/missions.js';

const STORAGE_KEY = 'devre.missions';

/** Mission list, the bar for the current mission, and saved progress. */
export class Missions {
  #done = new Set();
  #active = null;
  #solved = false;

  constructor({ bar, list, dialog, store, view, i18n }) {
    Object.assign(this, { bar, list, dialog, store, view, i18n });
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const known = (key) => MISSIONS.some((m) => m.key === key);
      this.#done = new Set((saved?.done ?? []).filter(known));
      this.#active = known(saved?.active) ? saved.active : null;
    } catch { /* storage blocked or unreadable */ }
  }

  start(key) {
    this.#active = key;
    this.#solved = false;
    this.dialog.close();
    this.store.replace(MISSIONS.find((m) => m.key === key).doc);
    this.render();
    this.#save();
    this.view.fit();
  }

  stop() {
    if (!this.#active) return;
    this.#active = null;
    this.render();
    this.#save();
  }

  /** Hides the mission for a shared circuit, without forgetting it. */
  pause() {
    this.#active = null;
    this.render();
  }

  /** The shared circuit was adopted: a paused mission does not belong to it. */
  settle() { if (!this.#active) this.#save(); }

  /** Call after every solve. A solved mission stays solved while you play on. */
  check() {
    const mission = MISSIONS.find((m) => m.key === this.#active);
    if (!mission || this.#solved || !mission.check(this.store.doc, this.store.result)) return;
    this.#solved = true;
    this.#done.add(mission.key);
    this.render();
    this.#save();
  }

  render() {
    const t = (k) => this.i18n.t(k);
    this.list.replaceChildren(...MISSIONS.map(({ key }, k) => {
      const b = node('button', { type: 'button', onclick: () => this.start(key) },
        node('strong', { textContent: `${k + 1}. ${t(`mission.${key}`)}` }),
        node('span', { textContent: this.#done.has(key) ? `✓ ${t('missionDone')}` : t(`mission.${key}.goal`) }));
      b.classList.toggle('done', this.#done.has(key));
      return b;
    }));

    const key = this.#active;
    this.bar.hidden = !key;
    this.bar.classList.toggle('solved', this.#solved);
    if (!key) return;
    const next = MISSIONS[MISSIONS.findIndex((m) => m.key === key) + 1];
    const text = node('p', { textContent: this.#solved ? t(`mission.${key}.done`) : t(`mission.${key}.goal`) });
    const title = node('strong', { textContent: this.#solved ? t('missionSolved') : t(`mission.${key}`) });
    const hint = node('button', { type: 'button', textContent: t('hint'), onclick: () => {
      text.textContent = t(`mission.${key}.hint`);
      hint.remove();
    } });
    const close = node('button', { type: 'button', className: 'close', textContent: '×', onclick: () => this.stop() });
    close.setAttribute('aria-label', t('leaveMission'));
    const go = this.#solved
      ? node('button', { type: 'button', className: 'primary', textContent: next ? t('nextMission') : t('missions'),
        onclick: () => (next ? this.start(next.key) : this.dialog.showModal()) })
      : hint;
    this.bar.replaceChildren(node('div', {}, title, text), go, close);
  }

  #save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ done: [...this.#done], active: this.#active })); } catch { /* not saved */ }
  }
}

function node(tag, props, ...children) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...children);
  return n;
}
