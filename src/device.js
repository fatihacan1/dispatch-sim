// One simulator at a time: started with simctl, watched and touched through idb_companion (gRPC on a socket of its own).
import grpc from '@grpc/grpc-js'; import loader from '@grpc/proto-loader';
import { execFile, spawn } from 'node:child_process'; import { EventEmitter } from 'node:events';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)); const wait = ms => new Promise(r => setTimeout(r, ms));
const COMPANION = ['/opt/homebrew/bin/idb_companion', '/usr/local/bin/idb_companion'].find(f => fs.existsSync(f)) || '';
export const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const run = (file, args, { input, timeout = 60_000, binary } = {}) => new Promise((ok, no) => {
  const p = execFile(file, args, { timeout, maxBuffer: 1 << 28, encoding: binary ? 'buffer' : 'utf8' }, (e, out, err) => e ? no(fail(String(err || e.message).trim().split('\n').slice(-3).join(' '))) : ok(out));
  if (input != null) { p.stdin.on('error', () => {}); p.stdin.end(input); }
});
export const simctl = (args, o) => run('xcrun', ['simctl', ...args], o);

export async function devices() {
  const all = JSON.parse(await simctl(['list', 'devices', 'available', '-j'])).devices;
  return Object.entries(all).filter(([r]) => r.includes('iOS')).flatMap(([r, l]) => l.map(d => ({ id: d.udid, name: d.name, os: r.split('.').pop().replace('iOS-', 'iOS ').replaceAll('-', '.'), booted: d.state === 'Booted', used: d.lastBootedAt || '' })))
    .sort((a, b) => b.booted - a.booted || b.used.localeCompare(a.used) || a.name.localeCompare(b.name));
}

const KEYS = { enter: 40, return: 40, escape: 41, backspace: 42, tab: 43, space: 44, right: 79, left: 80, down: 81, up: 82, delete: 76 };
const BUTTONS = { home: 'HOME', lock: 'LOCK', side: 'SIDE_BUTTON', siri: 'SIRI', 'volume-up': 'VOLUME_UP', 'volume-down': 'VOLUME_DOWN' };
const Idb = grpc.loadPackageDefinition(loader.loadSync(path.join(HERE, 'idb.proto'), { keepCase: true, longs: Number, enums: String, oneofs: true })).idb.CompanionService;

/** Emits 'change' (another device, on or off) and 'frame' (a whole JPEG). */
export class Device extends EventEmitter {
  now = null; frame = null; watchers = 0; #child = null; #client = null; #video = null; #idle = null; #turn = Promise.resolve(); #finger = null; #pending = null;
  get ready() { return !!this.now; }
  get companion() { return !!COMPANION; }

  /** Uses this device, and starts it when it is off. */
  use(id) { return this.#pending?.id === id ? this.#pending.job : (this.#pending = { id, job: this.#use(id).finally(() => { this.#pending = null; }) }).job; }
  async #use(id) {
    if (!COMPANION) throw fail('idb_companion is missing. Install it with: brew install facebook/fb/idb-companion', 503);
    if (this.now?.id === id && this.#client) return this.now;
    const d = (await devices()).find(x => x.id === id || x.name === id); if (!d) throw fail(`No such simulator: ${id}`, 404);
    if (this.now?.id === d.id) return this.now;
    this.release(); this.emit('starting', d);
    if (!d.booted) await simctl(['boot', d.id]).catch(e => { if (!/Booted/.test(e.message)) throw e; });
    await simctl(['bootstatus', d.id, '-b'], { timeout: 240_000 });
    const socket = path.join(os.tmpdir(), `dsim-${process.pid}-${d.id.slice(0, 8)}.sock`); fs.rmSync(socket, { force: true });
    const child = this.#child = spawn(COMPANION, ['--udid', d.id, '--grpc-domain-sock', socket, '--log-level', 'info'], { stdio: 'ignore' });
    child.on('error', () => {}); child.on('exit', () => { fs.rmSync(socket, { force: true }); if (this.#child === child) this.release(); });
    for (let i = 0; i < 150 && !fs.existsSync(socket); i++) { if (child.exitCode != null) throw fail('idb_companion ended at once', 500); await wait(100); }
    this.#client = new Idb(`unix:${socket}`, grpc.credentials.createInsecure(), { 'grpc.max_receive_message_length': -1 });
    const { target_description: t } = await this.#ask('describe', {}); const s = t.screen_dimensions;
    this.now = { id: d.id, name: d.name, os: d.os, width: s.width_points, height: s.height_points, scale: s.density }; this.emit('change'); this.#stream(); return this.now;
  }
  release() {
    const c = this.#child; this.#child = null; this.#stop(); this.#client?.close(); this.#client = null; this.#finger = null; this.frame = null; const had = this.now; this.now = null; c?.kill(); if (had) this.emit('change');
  }
  async off() { const d = this.now; if (!d) return; this.release(); await simctl(['shutdown', d.id]); this.emit('change'); }
  need() { if (!this.now || !this.#client) throw fail('No simulator is on. POST /api/boot first.', 409); return this.#client; }
  #ask(method, body) { return new Promise((ok, no) => { if (!this.#client) return no(fail('The simulator was closed.', 409)); this.#client[method](body, { deadline: Date.now() + 30_000 }, (e, v) => e ? no(fail(e.details || e.message, 500)) : ok(v)); }); }

  // ── The picture: only while somebody looks ──
  watch() { this.watchers++; clearTimeout(this.#idle); this.#stream(); let on = true; return () => { if (!on) return; on = false; if (--this.watchers === 0) this.#idle = setTimeout(() => this.#stop(), 4000); }; }
  #stream() {
    if (this.#video || !this.#client || !this.watchers) return; const v = this.#video = this.#client.video_stream();
    v.on('data', d => { const f = d.payload?.data; if (!f?.length || this.#video !== v || (this.frame && f.equals(this.frame))) return; this.frame = f; this.emit('frame', f); });
    const again = () => { if (this.#video !== v) return; this.#video = null; setTimeout(() => this.#stream(), 1000); }; v.on('error', again); v.on('end', again);
    v.write({ start: { fps: 60, format: 'MJPEG', compression_quality: 0.75, scale_factor: 0.6 } });
  }
  #stop() { const v = this.#video; this.#video = null; if (v) { v.on('error', () => {}); try { v.write({ stop: {} }); v.end(); } catch {} setTimeout(() => v.cancel(), 500).unref(); } }

  // ── Hands. Gestures go one after the other, never into each other. ──
  #hid(events) {
    const job = this.#turn.then(() => new Promise((ok, no) => { const s = this.need().hid({ deadline: Date.now() + 60_000 }, e => e ? no(fail(e.details || e.message, 500)) : ok()); for (const e of events) s.write(e); s.end(); }));
    this.#turn = job.catch(() => {}); return job;
  }
  #at(x, y) { const d = this.now; if (!d) throw fail('No simulator is on. POST /api/boot first.', 409); if (![x, y].every(Number.isFinite)) throw fail('x and y are numbers, in points'); if (x < 0 || y < 0 || x > d.width || y > d.height) throw fail(`(${x}, ${y}) is outside the screen of ${d.width} x ${d.height} points`); return { x, y }; }
  tap(x, y, hold = 0.06) { const point = this.#at(x, y), press = direction => ({ press: { action: { touch: { point } }, direction } }); return this.#hid([press('DOWN'), { delay: { duration: Math.min(Math.max(hold, 0.02), 10) } }, press('UP')]); }
  swipe(from, to, seconds = 0.35) { return this.#hid([{ swipe: { start: this.#at(...from), end: this.#at(...to), delta: 8, duration: Math.min(Math.max(seconds, 0.05), 10) } }]); }
  button(name) { const b = BUTTONS[name]; if (!b) throw fail(`button is one of: ${Object.keys(BUTTONS).join(', ')}`); const press = direction => ({ press: { action: { button: { button: b } }, direction } }); return this.#hid([press('DOWN'), { delay: { duration: 0.08 } }, press('UP')]); }
  key(name, times = 1) { const c = typeof name === 'number' ? name : KEYS[name]; if (!c) throw fail(`key is one of: ${Object.keys(KEYS).join(', ')}`); return this.#hid(Array.from({ length: Math.min(Math.max(times | 0, 1), 200) }, () => this.#stroke(c)).flat()); }
  #stroke(code, shift) { const k = (keycode, direction) => ({ press: { action: { key: { keycode } }, direction } }); return [...shift ? [k(shift, 'DOWN')] : [], k(code, 'DOWN'), k(code, 'UP'), ...shift ? [k(shift, 'UP')] : []]; }
  /** Always pasted: the keys of a hardware keyboard depend on its layout, a paste does not. */
  async type(text) {
    this.need(); const id = this.now.id; if (!text) return; const parts = String(text).split('\n');
    for (const [i, p] of parts.entries()) { if (i) await this.key('enter'); if (!p) continue; await simctl(['pbcopy', id], { input: p }); await this.#hid(this.#stroke(25, 227)); await wait(250); }
  }
  /** A finger of the user, live: down, any number of moves, up. */
  finger(phase, x, y) {
    const point = this.#at(x, y), send = direction => this.#finger.write({ press: { action: { touch: { point } }, direction } });
    if (phase === 'down') { this.#finger?.end(); this.#finger = this.need().hid(() => {}); this.#finger.on('error', () => {}); send('DOWN'); }
    else if (!this.#finger) return; else if (phase === 'move') send('DOWN'); else { send('UP'); this.#finger.end(); this.#finger = null; }
  }

  // ── Eyes ──
  /** Every picture that changed while `act` runs and `ms` after it, with the moment it came. */
  async film(ms, act) {
    this.need(); const done = this.watch(), shots = []; for (let i = 0; i < 40 && !this.frame; i++) await wait(50);
    const t0 = performance.now(); if (this.frame) shots.push({ t: 0, jpeg: this.frame }); const add = jpeg => { if (shots.length < 1200) shots.push({ t: performance.now() - t0, jpeg }); }; this.on('frame', add);
    let acted = 0; try { await wait(120); acted = performance.now() - t0; await act?.(); const left = ms - (performance.now() - t0 - acted); if (left > 0) await wait(left); } finally { this.removeListener('frame', add); done(); } return { shots, acted, took: performance.now() - t0 };
  }
  async tree() { this.need(); const { json } = await this.#ask('accessibility_info', { format: 'NESTED' }); return JSON.parse(json); }
  async apps() { this.need(); const { apps } = await this.#ask('list_apps', {}); return (apps || []).map(a => ({ id: a.bundle_id, name: a.name, own: a.install_type === 'user', running: a.process_state === 'RUNNING' })).sort((a, b) => b.own - a.own || a.name.localeCompare(b.name)); }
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
