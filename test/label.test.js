import test from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/editor/store.js';
import { routeAll } from '../js/editor/route.js';
import { wrap } from '../js/parts/label.js';
import { EXAMPLES } from '../js/lessons/examples.js';

test('notes wrap by words and break only long ones', () => {
  assert.deepEqual(wrap('kısa'), ['kısa']);
  assert.deepEqual(wrap('bir\niki'), ['bir', 'iki']);
  const lines = wrap('Önce üstteki anahtarı kapat ve LED yanıyor mu diye izle');
  assert.ok(lines.length === 2 && lines.every((l) => l.length <= 28));
  assert.deepEqual(wrap('x'.repeat(60)).map((l) => l.length), [28, 28, 4]);
});

test('a note changes neither the solution nor the wires', () => {
  const store = new Store();
  store.replace(EXAMPLES.find((e) => e.key === 'twoBranches').doc);
  const amps = store.result.parts.get('l').i, routes = JSON.stringify([...routeAll(store.doc)]);
  const id = store.addPart('label', 0, 100);
  store.rename(id, 'Bu telin tam üstünde duran bir not');
  assert.equal(store.result.parts.get('l').i, amps);
  assert.equal(JSON.stringify([...routeAll(store.doc)]), routes);
  store.rotate(id);
  assert.equal(store.part(id).rot, 0);
});

test('typing a name is one undo step', () => {
  const store = new Store();
  const id = store.addPart('bulb', 0, 0);
  for (const s of ['L', 'La', 'Lamba']) store.rename(id, s);
  store.endMerge();
  store.undo();
  assert.equal(store.part(id).props.name, undefined);
  store.redo();
  assert.equal(store.part(id).props.name, 'Lamba');
});
