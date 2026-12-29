// One simulator at a time: started with simctl, watched and touched through idb_companion (gRPC on a socket of its own).
import grpc from '@grpc/grpc-js'; import loader from '@grpc/proto-loader';
import { spawn } from 'node:child_process';
import { Phone, fail, run, wait } from './phone.js'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const COMPANION = ['/opt/homebrew/bin/idb_companion', '/usr/local/bin/idb_companion'].find(f => fs.existsSync(f)) || '';
export const simctl = (args, o) => run('xcrun', ['simctl', ...args], o);

/** iOS-27-2-iPhone19-4, a runtime for one phone only, is iOS 27.2 all the same. */
export const version = r => r.split('.').pop().replace(/^iOS-(\d+(?:-\d+)*).*$/, (_, v) => `iOS ${v.replaceAll('-', '.')}`);

export async function devices() {
  const all = JSON.parse(await simctl(['list', 'devices', 'available', '-j'])).devices;
  return Object.entries(all).filter(([r]) => r.includes('iOS')).flatMap(([r, l]) => l.map(d => ({ id: d.udid, platform: 'ios', name: d.name, os: version(r), booted: d.state === 'Booted', used: d.lastBootedAt || '' })))
    .sort((a, b) => b.booted - a.booted || b.used.localeCompare(a.used) || a.name.localeCompare(b.name));
}

const KEYS = { enter: 40, return: 40, escape: 41, backspace: 42, tab: 43, space: 44, right: 79, left: 80, down: 81, up: 82, delete: 76 };
const BUTTONS = { home: 'HOME', lock: 'LOCK', side: 'SIDE_BUTTON', siri: 'SIRI', 'volume-up': 'VOLUME_UP', 'volume-down': 'VOLUME_DOWN' };
const Idb = grpc.loadPackageDefinition(loader.loadSync(path.join(HERE, 'idb.proto'), { keepCase: true, longs: Number, enums: String, oneofs: true })).idb.CompanionService;

/** The screen in use, in points and the way it stands now: an iPhone Duo has two, and any phone can be turned on its side. */
export function shape(t) {
  const own = (t.displays || []).filter(d => d.integrated), d = own.find(d => d.active), s = t.screen_dimensions; if (!d?.width || !d.density) return { width: s.width_points, height: s.height_points, scale: s.density };
  const width = Math.round(d.width / d.density), height = Math.round(d.height / d.density);
  // The corners of a Duo, from the mask of its screens: the cover is nearly square at the hinge and round on the other side. Clockwise from the top left.
  const corners = own.length < 2 ? undefined : d.name !== 'LCD' ? [55, 55, 55, 55] : width < height ? [8, 62, 62, 8] : [8, 8, 8, 8];
  return { width, height, scale: d.density, corners };
}
/** Width and height of a JPEG, as "838x1220". */
export function sized(f) { for (let i = 2; i + 9 < f.length && f[i] === 0xff;) { if (f[i + 1] >= 0xc0 && f[i + 1] <= 0xc2) return `${f.readUInt16BE(i + 7)}x${f.readUInt16BE(i + 5)}`; i += 2 + f.readUInt16BE(i + 2); } return ''; }
const lies = s => { const [w, h] = s.split('x').map(Number); return w > h; };

/** Does this iPad lie on its side? Only a picture of it says so: its size is in the first bytes of the file. */
async function padLies(id) {
  const to = path.join(os.tmpdir(), `dsim-${process.pid}-side.png`);
  try { await simctl(['io', id, 'screenshot', '--type=png', to]); const b = fs.readFileSync(to); return b.readUInt32BE(16) > b.readUInt32BE(20); } catch { return false; } finally { fs.rmSync(to, { force: true }); }
}
/** Emits 'change' (another device, on or off, opened or turned) and 'frame' (a whole JPEG). */
export class Ios extends Phone {
  #child = null; #client = null; #video = null; #turn = Promise.resolve(); #finger = null; #posing = null; #eye = null; #size = ''; #dumb = 0;
  get companion() { return !!COMPANION; }

  async start(id) {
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
    const { target_description: t } = await this.#ask('describe', {});
    this.now = { id: d.id, platform: 'ios', name: d.name, os: d.os, ...shape(t) }; if (/^iPad/.test(d.name)) { this.#lying = await padLies(d.id); this.now = { ...this.now, ...this.#held(shape(t)) }; } this.emit('change'); this.stream(); return this.now;
  }
  #lying = false;
  #held(s) { return this.#lying && /^iPad/.test(this.now?.name) && s.width < s.height ? { ...s, width: s.height, height: s.width } : s; }
  /** Opened, closed or turned since the last look? Asked before every act, when the picture changes its size, and once a second while somebody watches. */
  pose() {
    return this.#posing ??= (async () => {
      const id = this.now?.id, t = (await this.#ask('describe', {}, 6000)).target_description, s = this.#held(shape(t)), n = this.now; this.#dumb = 0; if (!id || n?.id !== id) return;
      // Shut down from outside: the page says so instead of staying empty.
      if (/^shut/i.test(t.state || '')) return this.release(); // Asked while it still started, a Duo did not name its second screen: it stayed a phone that is equally round on all sides and could not be opened.
      if (s.width === n.width && s.height === n.height && (!s.corners || String(s.corners) === String(n.corners))) return;
      this.now = { ...n, ...s }; this.emit('change');
    })().catch(e => { if (e.late && ++this.#dumb >= 2) this.#revive(); }).finally(() => { this.#posing = null; });
  }
  /** idb_companion can lock itself up for good, for example while a phone is turned: the picture then stands still and no touch arrives. A new one takes over; the phone stays on. */
  #revive() { const id = this.now?.id; this.#dumb = 0; if (!id) return; this.#child?.kill('SIGKILL'); this.release(); this.start(id).catch(() => {}); }
  /** Upright or on its side, whichever way that is called: an opened Duo lies when it is held like a phone. And opened or folded, for a Duo. */
  async turn({ to, open }) {
    this.need(); const settle = async ok => { for (let i = 0; i < 12; i++) { await wait(250); await this.pose(); if (ok()) return true; } return false; };
    if (open != null) { if (!this.now.corners) await this.pose(); if (!this.now?.corners) throw fail('Only an iPhone Duo folds'); await this.#hid([{ hinge: { angle: open ? 180 : 0 } }]); await wait(1200); await this.pose(); }
    // An iPad is always described as if it stood upright: it turns when it is told to, and that is remembered.
    if (to && /^iPad/.test(this.now.name)) { await this.#ask('set_orientation', { orientation: to === 'upright' ? 'PORTRAIT' : 'LANDSCAPE_LEFT' }, 8000); this.#lying = to !== 'upright'; await wait(800); await this.pose(); return this.now; }
    if (to) { const right = () => this.now && this.now.width < this.now.height === (to === 'upright'); await this.pose(); if (!right()) for (const orientation of ['PORTRAIT', 'LANDSCAPE_LEFT']) { await this.#ask('set_orientation', { orientation }, 8000); if (await settle(right)) break; } if (!right()) throw fail('The app in front does not turn that way'); }
    return this.now;
  }
  release() {
    this.#lying = false;
    const c = this.#child; this.#child = null; this.stop(); this.#client?.close(); this.#client = null; this.#finger = null; this.frame = null; const had = this.now; this.now = null; c?.kill(); if (had) this.emit('change');
  }
  async off() { const d = this.now; if (!d) return; this.release(); await simctl(['shutdown', d.id]); this.emit('change'); }
  need() { if (!this.now || !this.#client) throw fail('No simulator is on. POST /api/boot first.', 409); return this.#client; }
  #ask(method, body, ms = 30_000) { return new Promise((ok, no) => { if (!this.#client) return no(fail('The simulator was closed.', 409)); this.#client[method](body, { deadline: Date.now() + ms }, (e, v) => e ? no(Object.assign(fail(e.details || e.message, 500), { late: e.code === 4 })) : ok(v)); }); }

  // ── The picture: only while somebody looks ──
  stream() {
    if (this.#video || !this.#client || !this.watchers) return; clearInterval(this.#eye); this.#eye = setInterval(() => this.pose(), 1000); this.#eye.unref(); this.#size = ''; const v = this.#video = this.#client.video_stream();
    const show = f => { if (this.#video !== v || (this.frame && f.equals(this.frame))) return; this.frame = f; this.emit('frame', f); };
    // The first picture of a screen that lies on its side comes standing, the next one is right: one that does not fit waits for its size or its successor.
    let held = null; const fits = f => { const size = sized(f); return !size || !this.now || lies(size) === this.now.width > this.now.height; };
    v.on('data', d => {
      const f = d.payload?.data; if (!f?.length || this.#video !== v) return; const size = sized(f), other = size !== this.#size; this.#size = size;
      if (fits(f)) { held = null; show(f); } else held = f;
      if (other) this.pose().then(() => { if (held && fits(held)) { show(held); held = null; } });
    });
    const again = () => { if (this.#video !== v) return; this.#video = null; setTimeout(() => this.stream(), 1000); }; v.on('error', again); v.on('end', again);
    v.write({ start: { fps: 60, format: 'MJPEG', compression_quality: 0.85, scale_factor: Math.min(2 / this.now.scale, 0.99) } });
  }
  stop() { clearInterval(this.#eye); const v = this.#video; this.#video = null; if (v) { v.on('error', () => {}); try { v.write({ stop: {} }); v.end(); } catch {} setTimeout(() => v.cancel(), 500).unref(); } }

  // ── Hands. Gestures go one after the other, never into each other. ──
  #hid(events) {
    const job = this.#turn.then(() => new Promise((ok, no) => { const s = this.need().hid({ deadline: Date.now() + 60_000 }, e => e ? no(fail(e.details || e.message, 500)) : ok()); for (const e of events) s.write(e); s.end(); }));
    this.#turn = job.catch(() => {}); return job;
  }
  tap(x, y, hold = 0.06) { const point = this.at(x, y), press = direction => ({ press: { action: { touch: { point } }, direction } }); return this.#hid([press('DOWN'), { delay: { duration: Math.min(Math.max(hold, 0.02), 10) } }, press('UP')]); }
  swipe(from, to, seconds = 0.35) { return this.#hid([{ swipe: { start: this.at(...from), end: this.at(...to), delta: 8, duration: Math.min(Math.max(seconds, 0.05), 10) } }]); }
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
    const point = this.at(x, y), send = direction => this.#finger.write({ press: { action: { touch: { point } }, direction } });
    if (phase === 'down') { this.#finger?.end(); this.#finger = this.need().hid(() => {}); this.#finger.on('error', () => {}); send('DOWN'); }
    else if (!this.#finger) return; else if (phase === 'move') send('DOWN'); else { send('UP'); this.#finger.end(); this.#finger = null; }
  }

  // ── Eyes ──
  async tree() { this.need(); const { json } = await this.#ask('accessibility_info', { format: 'NESTED' }); return JSON.parse(json); }
  async apps() { this.need(); const { apps } = await this.#ask('list_apps', {}); return (apps || []).map(a => ({ id: a.bundle_id, name: a.name, own: a.install_type === 'user', running: a.process_state === 'RUNNING' })).sort((a, b) => b.own - a.own || a.name.localeCompare(b.name)); }
  async shot(to, full) {
    // An iPhone Duo has two screens and simctl wants to hear which: the one that is in use.
    this.need(); const own = ((await this.#ask('describe', {})).target_description.displays || []).filter(d => d.integrated), on = own.length > 1 && own.find(d => d.active);
    await simctl(['io', this.now.id, 'screenshot', '--type=png', ...on ? [`--display=${on.name}`] : [], to]);
    // As wide as its points, so a place in the picture is the place to tap.
    if (!full) { const w = Number(/pixelWidth: (\d+)/.exec(await run('sips', ['-g', 'pixelWidth', to]))[1]); await run('sips', ['--resampleWidth', String(Math.round(w / this.now.scale)), to]); }
  }
  install(file) { return simctl(['install', this.now.id, file], { timeout: 180_000 }); }
  launch(app, fresh) { return simctl(['launch', ...fresh ? ['--terminate-running-process'] : [], this.now.id, app]); }
  close(app) { return simctl(['terminate', this.now.id, app]); }
  open(url) { return simctl(['openurl', this.now.id, url]); }
  async appearance(mode) { if (mode) await simctl(['ui', this.now.id, 'appearance', mode]); return mode || (await simctl(['ui', this.now.id, 'appearance'])).trim(); }
  logs(app, s) { return simctl(['spawn', this.now.id, 'log', 'show', '--style', 'compact', '--last', `${s}s`, '--predicate', `process == "${app}" OR subsystem == "${app}"`]); }
}
