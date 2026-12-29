import test from 'node:test'; import assert from 'node:assert/strict'; import { room, seat } from '../src/rooms.js';
test('a page whose phone is off leads to the phone of the project that is on', () => {
  const main = room('seat-a'), pad = room('seat-a-ipad'), other = room('seat-b'); assert.equal(seat(main), main);
  other.phone = { now: { id: 'x' } }; assert.equal(seat(main), main); pad.phone = { now: { id: 'p' } }; assert.equal(seat(main), pad);
  main.phone = { now: { id: 'm' } }; assert.equal(seat(main), main); for (const r of [main, pad, other]) r.phone = null;
});
