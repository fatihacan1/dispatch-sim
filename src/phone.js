// What every phone has, an iOS Simulator or an Android emulator: one turn at starting, a picture while somebody looks, a film, and what is on the screen in words.
import { execFile } from 'node:child_process'; import { EventEmitter } from 'node:events';

export const wait = ms => new Promise(r => setTimeout(r, ms));
export const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const run = (file, args, { input, env, timeout = 60_000, binary } = {}) => new Promise((ok, no) => {
  const p = execFile(file, args, { env, timeout, windowsHide: true, maxBuffer: 1 << 28, encoding: binary ? 'buffer' : 'utf8' }, (e, out, err) => e ? no(fail(String(err || e.message).trim().split('\n').slice(-3).join(' '))) : ok(out));
  if (input != null) { p.stdin.on('error', () => {}); p.stdin.end(input); }
});

/** Emits 'starting', 'change' (another device, on or off) and 'frame' (a whole picture, JPEG or PNG). A kind of phone brings start, release, stream, stop, need and its hands. */
export class Phone extends EventEmitter {
  now = null; frame = null; watchers = 0; #idle = null; #pending = null;
  get ready() { return !!this.now; }
  /** Uses this device, and starts it when it is off. */
  use(id) { return this.#pending?.id === id ? this.#pending.job : (this.#pending = { id, job: this.start(id).finally(() => { this.#pending = null; }) }).job; }
  watch() { this.watchers++; clearTimeout(this.#idle); this.stream(); let on = true; return () => { if (!on) return; on = false; if (--this.watchers === 0) this.#idle = setTimeout(() => this.stop(), 4000); }; }
  at(x, y) { const d = this.now; if (!d) throw fail('No phone is on. POST /api/boot first.', 409); if (![x, y].every(Number.isFinite)) throw fail('x and y are numbers, in points'); if (x < 0 || y < 0 || x > d.width || y > d.height) throw fail(`(${x}, ${y}) is outside the screen of ${d.width} x ${d.height} points`); return { x, y }; }
  /** Every picture that changed while `act` runs and `ms` after it, with the moment it came. */
  async film(ms, act) {
    this.need(); const done = this.watch(), shots = []; for (let i = 0; i < 40 && !this.frame; i++) await wait(50);
    const t0 = performance.now(); if (this.frame) shots.push({ t: 0, jpeg: this.frame }); const add = jpeg => { if (shots.length < 1200) shots.push({ t: performance.now() - t0, jpeg }); }; this.on('frame', add);
    let acted = 0; try { await wait(120); acted = performance.now() - t0; await act?.(); const left = ms - (performance.now() - t0 - acted); if (left > 0) await wait(left); } finally { this.removeListener('frame', add); done(); } return { shots, acted, took: performance.now() - t0 };
  }
}

/** What a person can see and press, one line for each: words, kind, and the middle to tap. */
export function seen(tree, all = false) {
  const out = [], round = n => Math.round(n); const walk = (n, depth) => {
    const f = n.frame, label = n.AXLabel || n.title || '', value = n.AXValue ?? '', id = n.AXUniqueId || '';
    if (f?.width > 0 && f?.height > 0 && depth && (all || label || value || /Button|Field|Switch|Slider|Cell|Link|Tab/.test(n.type || ''))) out.push({ type: n.type, label, ...value !== '' && { value: String(value) }, ...id && id !== label && { id }, ...n.enabled === false && { enabled: false }, x: round(f.x + f.width / 2), y: round(f.y + f.height / 2), w: round(f.width), h: round(f.height) });
    for (const c of n.children || []) walk(c, depth + 1);
  }; for (const n of [tree].flat()) walk(n, 0); return out;
}
export function find(list, { label, id }) {
  const low = s => String(s || '').toLocaleLowerCase(); if (id) return list.find(e => e.id === id || e.label === id);
  const want = low(label); return list.find(e => low(e.label) === want) || list.find(e => low(e.label).includes(want)) || list.find(e => low(e.value).includes(want));
}

/** What a film says without looking: when it moved, for how long, and where it stood still in between. */
export function motion(shots, acted) {
  const moved = shots.slice(1).filter(s => s.t >= acted), gaps = moved.slice(1).map((s, i) => ({ at: Math.round(moved[i].t - acted), ms: Math.round(s.t - moved[i].t) }));
  // A pause of a quarter of a second is the end of one movement and the start of another, not a stutter.
  const within = gaps.filter(g => g.ms < 250), mean = within.length ? within.reduce((n, g) => n + g.ms, 0) / within.length : 0;
  return { changed: moved.length, first: moved.length ? Math.round(moved[0].t - acted) : null, last: moved.length ? Math.round(moved.at(-1).t - acted) : null, fps: mean ? Math.round(1000 / mean) : 0, stutters: within.filter(g => g.ms > 50).slice(0, 20), pauses: gaps.filter(g => g.ms >= 250).slice(0, 20) };
}
/** At most `n` of them, evenly in time, always with the first and the last. */
export function pick(shots, n) { if (shots.length <= n) return shots; const a = shots[0].t, b = shots.at(-1).t, out = []; for (let i = 0; i < n; i++) { const at = a + (b - a) * i / (n - 1), s = shots.reduce((x, y) => Math.abs(y.t - at) < Math.abs(x.t - at) ? y : x); if (out.at(-1) !== s) out.push(s); } return out; }
