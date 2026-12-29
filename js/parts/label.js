const LINE_CHARS = 28;
const LINE_HEIGHT = 20;
const CHAR_WIDTH = 8.6;

/** Splits a note into short lines, breaking words only when they do not fit. */
export function wrap(text) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (let word of paragraph.split(/\s+/)) {
      if (line && line.length + 1 + word.length > LINE_CHARS) { lines.push(line); line = ''; }
      while (word.length > LINE_CHARS) { lines.push(word.slice(0, LINE_CHARS)); word = word.slice(LINE_CHARS); }
      line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
  }
  return lines;
}

/** Free text on the canvas. Its text is `props.name`, like any part's name. */
export const label = {
  note: true,
  hideReading: true,
  terminals: [],
  box: { x: -40, y: -18, w: 80, h: 36 },
  lineHeight: LINE_HEIGHT,
  boxFor({ name }) {
    if (!name) return label.box;
    const lines = wrap(name), w = Math.max(40, Math.max(...lines.map((l) => l.length)) * CHAR_WIDTH + 24);
    const h = lines.length * LINE_HEIGHT + 16;
    return { x: -w / 2, y: -h / 2, w, h };
  },
  defaults: {},
  controls: [],
  /** Icon only: the text itself is user input and never goes into markup. */
  draw: () => `<rect x="-38" y="-16" width="76" height="32" rx="7" fill="#fff3c4" stroke="#d9b64a" stroke-width="2"/>
    <path d="M-24-5H24M-24 5H8" stroke="#5c4a12" stroke-width="4" stroke-linecap="round"/>`,
};
