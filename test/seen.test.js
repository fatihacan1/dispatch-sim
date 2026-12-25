import test from 'node:test'; import assert from 'node:assert/strict'; import { quote, tree as android } from '../src/android.js'; import { find, motion, pick, seen } from '../src/phone.js';
const n = (type, AXLabel, x, more = {}) => ({ type, AXLabel, frame: { x, y: 10, width: 20, height: 40 }, children: [], ...more });
const tree = [{ ...n('Application', 'App', 0), children: [n('Button', 'Ayarlar ve gizlilik', 0), n('Button', 'Ayarlar', 100, { AXUniqueId: 'settings' }), n('Group', '', 5, { children: [n('TextField', null, 40, { AXValue: 'Merhaba' })] }), n('Button', 'Gone', 0, { frame: { x: 0, y: 0, width: 0, height: 0 } })] }];
test('only what can be seen, with the place to tap', () => { const l = seen(tree); assert.deepEqual(l.map(e => e.label), ['Ayarlar ve gizlilik', 'Ayarlar', '']); assert.deepEqual([l[1].x, l[1].y], [110, 30]); assert.equal(l[2].value, 'Merhaba'); });
test('the exact name wins over a part of one', () => { const l = seen(tree); assert.equal(find(l, { label: 'ayarlar' }).x, 110); assert.equal(find(l, { label: 'gizlilik' }).x, 10); assert.equal(find(l, { id: 'settings' }).x, 110); assert.equal(find(l, { label: 'yok' }), undefined); });
test('a film says when it moved, stuttered and paused', () => { const f = motion([0, 100, 116, 132, 212, 228, 900, 916].map(t => ({ t })), 90); assert.equal(f.first, 10); assert.equal(f.last, 826); assert.deepEqual(f.stutters, [{ at: 42, ms: 80 }]); assert.deepEqual(f.pauses, [{ at: 138, ms: 672 }]); assert.equal(motion([{ t: 0 }], 5).first, null); });
test('frames are picked evenly, with both ends', () => { const l = Array.from({ length: 101 }, (_, t) => ({ t })); assert.deepEqual(pick(l, 5).map(s => s.t), [0, 25, 50, 75, 100]); assert.equal(pick(l.slice(0, 3), 5).length, 3); });
test('the lantern always has something to do, one act after another', async () => {
  globalThis.matchMedia = () => ({ matches: false }); const { acts, follows } = await import('../public/pal.js'); let was = 'wave', seen = ['wave']; const met = new Set();
  for (const [name, a] of Object.entries(acts)) { for (const n of a.next || []) assert.ok(acts[n], `${name} leads to ${n}`); for (let t = 0; t <= a.long; t += .05) for (const v of [...Object.values(a.at(t)), ...a.flies?.(t) || []]) assert.ok(Number.isFinite(v), `${name} at ${t}`); }
  for (let i = 0; i < 400; i++) { const next = follows(was, seen, (i * .618) % 1); assert.notEqual(next, was); met.add(next); was = next; seen = [...seen, next].slice(-5); }
  assert.equal(met.size, Object.keys(acts).length); assert.equal(follows('firefly', []), 'glow');
});
test('an Android screen reads like an iOS one, in points', () => {
  const l = seen(android(`<?xml version='1.0'?><hierarchy rotation="0"><node class="android.widget.FrameLayout" bounds="[0,0][1080,2400]" text="" content-desc=""><node class="android.view.ViewGroup" clickable="true" content-desc="A &amp; B &gt; &#199;ay" bounds="[0,200][200,400]" /><node class="android.widget.EditText" hint="Name" text="Merhaba" resource-id="name" bounds="[100,600][300,800]" /></node></hierarchy>`, 2));
  assert.deepEqual(l.map(e => [e.type, e.label, e.x, e.y]), [['Button', 'A & B > Çay', 50, 150], ['TextField', 'Name', 100, 350]]); assert.equal(l[1].value, 'Merhaba'); assert.equal(l[1].id, 'name');
});
test('words for the shell of the phone stay words', () => assert.equal(quote("a'; reboot"), "'a'\\''; reboot'"));
test('every project gets a phone of its own', async () => {
  const { choose } = await import('../src/rooms.js'); const d = (id, platform, name, booted) => ({ id, platform, name, booted });
  const all = [d('a', 'ios', 'iPhone 17 Pro', true), d('t', 'ios', 'iPad', false), d('b', 'ios', 'iPhone Air', false), d('x', 'android', 'Android Phone', true)];
  assert.equal(choose(all, { taken: new Set() }).id, 'a'); assert.equal(choose(all, { platform: 'ios', taken: new Set(['a']) }).id, 'b', 'a phone before a tablet');
  assert.equal(choose(all, { own: 'b', taken: new Set() }).id, 'b', 'the one it had'); assert.equal(choose(all, { platform: 'android', own: 'a', taken: new Set() }).id, 'x');
  assert.equal(choose(all, { platform: 'android', taken: new Set(['x']) }), null);
});
test('the Duo of a project belongs to it, another project does not', async () => {
  const { root } = await import('../src/rooms.js'), { version } = await import('../src/ios.js'); for (const n of ['prefelt', 'prefelt-duo', 'prefelt-android', 'prefelt-tester', 'prefelt-2']) assert.equal(root(n), 'prefelt'); assert.equal(root('dispatch-app'), 'dispatch-app');
  assert.equal(version('com.apple.CoreSimulator.SimRuntime.iOS-27-2-iPhone19-4'), 'iOS 27.2'); assert.equal(version('com.apple.CoreSimulator.SimRuntime.iOS-26-5'), 'iOS 26.5');
});
test('a Duo that is opened or turned has the size of the screen in use', async () => {
  const { shape, sized } = await import('../src/ios.js'), screen_dimensions = { width_points: 466, height_points: 678, density: 3 }, d = (name, width, height, active) => ({ name, integrated: true, width, height, density: 3, active });
  const of = (...displays) => { const s = shape({ screen_dimensions, displays }); return [s.width, s.height]; };
  assert.deepEqual(of(d('LCD-1', 2853, 2007, true), d('LCD', 1398, 2034)), [951, 669]); assert.deepEqual(of(d('LCD-1', 2007, 2853, true), d('LCD', 1398, 2034)), [669, 951]); assert.deepEqual(of(d('LCD-1', 2853, 2007), d('LCD', 1398, 2034, true)), [466, 678]);
  assert.deepEqual(of(), [466, 678], 'an older companion names no displays'); assert.deepEqual(of({ name: 'TVOut', active: true, width: 720, height: 480, density: 1 }), [466, 678]);
  assert.deepEqual(shape({ screen_dimensions, displays: [d('LCD', 1398, 2034, true), d('LCD-1', 2853, 2007)] }).corners, [8, 62, 62, 8]); assert.equal(shape({ screen_dimensions, displays: [d('LCD', 1206, 2622, true)] }).corners, undefined, 'other phones keep theirs');
  assert.equal(sized(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 11, 8, 4, 0xc4, 3, 0x46, 3])), '838x1220'); assert.equal(sized(Buffer.from('nothing')), '');
});
