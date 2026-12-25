import test from 'node:test'; import assert from 'node:assert/strict'; import { cut, lines, names, tail } from '../src/brief.js';
test('a screen is a line for each thing, once, and says how much is left out', () => {
  const b = { type: 'Button', label: 'Settings', x: 10, y: 20 }, r = lines([b, { ...b, type: 'StaticText' }, { type: 'TextField', label: 'Name', value: 'Ay\nşe', id: 'name', enabled: false, x: 1, y: 2 }]);
  assert.deepEqual(r, { elements: ['Button "Settings" @10,20', 'TextField "Name" = Ay şe #name (off) @1,2'] });
  const many = lines(Array.from({ length: 90 }, (_, i) => ({ ...b, x: i }))); assert.equal(many.elements.length, 80); assert.equal(many.more, 10);
});
test('a log keeps its end and says repeats once', () => {
  const r = tail(['12:00:01.100 app[1:2] first', '12:00:02.100 app[1:2] again', '12:00:03.100 app[1:2] again', '', `x${'y'.repeat(500)}`].join('\n'), { most: 2, wide: 50 });
  assert.equal(r.earlier, 1); assert.match(r.lines[0], /12:00:03.*again \(2 times\)$/); assert.equal(r.lines[1].length, 50);
});
test('labels are short and each only once', () => { assert.equal(names([{ label: 'A' }, { label: 'A' }, { label: '' }, { label: 'b'.repeat(40) }]), `A | ${'b'.repeat(31)}…`); assert.equal(cut(null, 5), ''); });
test('the two phones of a project know of each other, and no other project does', async () => {
  const { family, room } = await import('../src/rooms.js'); const a = room('shop'), b = room('shop-android'), c = room('shopping'); const heard = [];
  for (const r of [a, c]) r.watching.add({ write: t => heard.push([r.name, t.split('\n')[0]]) }); b.did('Tap: Pay');
  assert.deepEqual(family('shop').map(r => r.name), ['shop', 'shop-android']); assert.deepEqual(heard, [['shop', 'event: elsewhere']]);
});
