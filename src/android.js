// An Android emulator, with the same hands and eyes as the iOS Simulator. Everything comes from Google's own SDK: adb, and the emulator's gRPC
// door, whose description is read from the SDK in use, so both always fit each other.
import grpc from '@grpc/grpc-js'; import loader from '@grpc/proto-loader';
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Phone, fail, run, wait } from './phone.js';

const HOME = os.homedir(), WIN = process.platform === 'win32', exe = n => WIN ? `${n}.exe` : n;
const here = f => fs.existsSync(f);
/** Where the SDK is: what the environment says, or where Android Studio puts it. */
export const sdk = () => [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, WIN && path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'), path.join(HOME, 'Library/Android/sdk'), path.join(HOME, 'Android/Sdk')]
  .find(d => d && here(path.join(d, 'emulator', exe('emulator'))) && here(path.join(d, 'platform-tools', exe('adb')))) || '';
const AVDS = () => process.env.ANDROID_AVD_HOME || path.join(HOME, '.android', 'avd');
const adb = (serial, args, o) => run(path.join(sdk(), 'platform-tools', exe('adb')), [...serial ? ['-s', serial] : [], ...args], o);
/** adb hands its words to a shell on the phone: each is quoted there. */
export const quote = s => `'${String(s).replaceAll("'", `'\\''`)}'`;
const ini = f => { try { return Object.fromEntries(fs.readFileSync(f, 'utf8').split(/\r?\n/).map(l => l.split(/\s*=\s*(.*)/s)).filter(p => p.length > 1).map(([k, v]) => [k.trim(), v.trim()])); } catch { return {}; } };

/** The emulators that run now, as they say it themselves: AVD, adb name, gRPC port and its key. */
function running() {
  const dirs = [path.join(HOME, 'Library/Caches/TemporaryItems/avd/running'), path.join(process.env.LOCALAPPDATA || HOME, 'Temp', 'avd', 'running'), process.env.XDG_RUNTIME_DIR && path.join(process.env.XDG_RUNTIME_DIR, 'avd', 'running')];
  return dirs.filter(d => d && here(d)).flatMap(d => fs.readdirSync(d).filter(f => /^pid_\d+\.ini$/.test(f)).map(f => ({ pid: Number(f.slice(4, -4)), ...ini(path.join(d, f)) }))).filter(r => { try { process.kill(r.pid, 0); return true; } catch { return false; } })
    .map(r => ({ avd: r['avd.id'] || r['avd.name'], serial: `emulator-${r['port.serial']}`, port: r['grpc.port'], token: r['grpc.token'] }));
}
const version = dir => { const n = Number(/android-(\d+)/.exec(dir || '')?.[1]); return n >= 33 ? `Android ${n - 20}` : n ? `Android API ${n}` : 'Android'; };
const OWN = 'Dispatch_Phone';
/** The best image there is, for a phone of our own when nobody made one: this machine's kind, a finished version. */
function image() {
  const root = path.join(sdk(), 'system-images'), abi = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64'; if (!sdk() || !here(root)) return null;
  return fs.readdirSync(root).filter(v => /^android-\d+(\.\d+)?$/.test(v)).sort((a, b) => parseFloat(b.slice(8)) - parseFloat(a.slice(8))).flatMap(v => fs.readdirSync(path.join(root, v)).filter(t => /^(google_apis|google_apis_playstore|default)$/.test(t)).map(t => ({ v, t, abi }))).find(i => here(path.join(root, i.v, i.t, abi, 'system.img'))) || null;
}
export const hasImage = () => !!image();
const shown = name => ['Android Phone', name.slice(OWN.length + 1)].filter(Boolean).join(' ');
function make(name = OWN) {
  const i = image(); if (!i) throw fail('No Android system image is installed. Read GET /help, ANDROID.', 503); const dir = path.join(AVDS(), `${name}.avd`); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'config.ini'), Object.entries({ 'AvdId': name, 'avd.ini.displayname': shown(name), 'avd.ini.encoding': 'UTF-8', 'abi.type': i.abi, 'hw.cpu.arch': i.abi === 'x86_64' ? 'x86_64' : 'arm64', 'hw.cpu.ncore': 4, 'hw.ramSize': 2048, 'hw.lcd.width': 1080, 'hw.lcd.height': 2400, 'hw.lcd.density': 420, 'hw.keyboard': 'yes', 'hw.mainKeys': 'no', 'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'auto', 'disk.dataPartition.size': '6G', 'image.sysdir.1': `system-images/${i.v}/${i.t}/${i.abi}/`, 'tag.id': i.t, 'PlayStore.enabled': i.t.includes('playstore') ? 'true' : 'false' }).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
  fs.writeFileSync(path.join(AVDS(), `${name}.ini`), `avd.ini.encoding=UTF-8\npath=${dir}\npath.rel=avd/${name}.avd\ntarget=${i.v}\n`);
}
export async function devices() {
  if (!sdk()) return []; const on = running(), made = here(AVDS()) ? fs.readdirSync(AVDS()).filter(f => f.endsWith('.ini')).map(f => f.slice(0, -4)) : [];
  const list = made.map(n => { const dir = ini(path.join(AVDS(), `${n}.ini`)).path || path.join(AVDS(), `${n}.avd`), c = ini(path.join(dir, 'config.ini')); let used = ''; try { used = fs.statSync(path.join(dir, 'userdata-qemu.img')).mtime.toISOString(); } catch {} return { id: `android:${n}`, platform: 'android', name: c['avd.ini.displayname'] || n.replaceAll('_', ' '), os: version(c['image.sysdir.1']), booted: on.some(r => r.avd === n), used }; });
  if (!list.length) { const i = image(); if (i) list.push({ id: `android:${OWN}`, platform: 'android', name: 'Android Phone', os: version(i.v), booted: false, used: '' }); }
  return list.sort((a, b) => b.booted - a.booted || b.used.localeCompare(a.used) || a.name.localeCompare(b.name));
}

const APART = fileURLToPath(new URL('./apart.js', import.meta.url));
const lives = pid => { try { process.kill(pid, 0); return pid > 0; } catch { return false; } };
/** Windows: adb's own server, started by a call that waits for its answer, keeps that call's line open for ever. So it is started by itself first. */
const server = () => WIN && new Promise(ok => { const p = spawn(path.join(sdk(), 'platform-tools', exe('adb')), ['start-server'], { stdio: 'ignore', windowsHide: true }); const t = setTimeout(ok, 15_000); for (const e of ['exit', 'error']) p.on(e, () => { clearTimeout(t); ok(); }); });
/** Windows: without the processor's help Android would take half an hour to start, or not start at all. */
async function quick() {
  if (!WIN) return; const said = await run(path.join(sdk(), 'emulator', exe('emulator-check')), ['accel'], { timeout: 20_000 }).catch(e => e.message); if (/is installed and usable|is operational/i.test(said)) return;
  throw fail('Windows does not lend Android the processor yet. Switch on "Windows Hypervisor Platform" (Turn Windows features on or off) and restart the computer; virtualization must be on in the BIOS too.', 503);
}
const KEYS = { enter: 66, return: 66, escape: 111, backspace: 67, tab: 61, space: 62, right: 22, left: 21, down: 20, up: 19, delete: 112 };
const BUTTONS = { home: 3, back: 4, recents: 187, lock: 26, side: 26, 'volume-up': 24, 'volume-down': 25 };

/** One more phone of our own, for a project that finds all of them in use. It is made when it starts. */
export function another(all) { const i = image(); if (!i) return null; const ids = new Set(all.map(d => d.id)); let n = 2, name = OWN; while (ids.has(`android:${name}`)) name = `${OWN}_${n++}`; return { id: `android:${name}`, platform: 'android', name: shown(name), os: version(i.v), booted: false, used: '' }; }

export class Android extends Phone {
  #serial = ''; #client = null; #meta = null; #video = null; #turn = Promise.resolve(); #finger = false;
  get companion() { return !!sdk(); }

  async start(id) {
    if (!sdk()) throw fail('The Android SDK is missing. Read GET /help, ANDROID.', 503); const name = id.replace(/^android:/, '');
    const all = await devices(); let d = all.find(x => x.id === `android:${name}` || x.name === id); if (!d && /^Dispatch_Phone(_\d+)?$/.test(name)) { make(name); d = (await devices()).find(x => x.id === `android:${name}`); } if (!d) throw fail(`No such Android phone: ${id}`, 404);
    if (this.now?.id === d.id) return this.now; this.release(); this.emit('starting', d); const avd = d.id.slice(8); if (avd === OWN && !here(path.join(AVDS(), `${OWN}.ini`))) make();
    const me = () => running().find(r => r.avd === avd); let pid = 0; const log = path.join(os.tmpdir(), `dispatch-sim-${avd}.log`), said = () => { try { return fs.readFileSync(log, 'utf8').slice(-4000); } catch { return ''; } };
    if (!me()) {
      // A fresh start each time: a kept state is quicker, and the first thing to break when the emulator is updated.
      await quick(); await server(); const file = path.join(sdk(), 'emulator', exe('emulator')), env = { ...process.env, ANDROID_HOME: sdk(), ANDROID_SDK_ROOT: sdk() };
      // Without a window the emulator on Windows would draw with the processor; the graphics card is asked for by name.
      const args = ['-avd', avd, '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-grpc-use-token', ...WIN ? ['-gpu', 'host'] : []];
      if (WIN) pid = Number(await run(process.execPath, [APART, log, file, ...args], { env, timeout: 20_000 }));
      else { const out = fs.openSync(log, 'w'), child = spawn(file, args, { detached: true, stdio: ['ignore', out, out], env }); fs.closeSync(out); child.on('error', () => { pid = -1; }); child.on('exit', () => { pid = -1; }); child.unref(); pid = child.pid || -1; }
    }
    const gone = () => { if (pid && !lives(pid)) throw fail(`The emulator ended: ${said().split('\n').filter(l => /ERROR|FATAL|PANIC/i.test(l)).slice(-2).join(' ') || said().trim().split('\n').at(-1) || 'it said nothing'}`, 500); };
    for (let i = 0; !me()?.port; i++) { gone(); if (i > 300) throw fail('The emulator did not start', 500); await wait(200); }
    const r = me(); this.#serial = r.serial;
    for (let i = 0; ; i++) { gone(); if ((await adb(r.serial, ['shell', 'getprop', 'sys.boot_completed'], { timeout: 8000 }).catch(() => '')).trim() === '1') break; if (i > 240) throw fail('Android did not finish starting', 500); await wait(750); }
    const def = grpc.loadPackageDefinition(loader.loadSync(path.join(sdk(), 'emulator', 'lib', 'emulator_controller.proto'), { keepCase: true, longs: Number, enums: String, defaults: true, oneofs: true, includeDirs: [path.join(sdk(), 'emulator', 'lib')] }));
    this.#client = new def.android.emulation.control.EmulatorController(`127.0.0.1:${r.port}`, grpc.credentials.createInsecure(), { 'grpc.max_receive_message_length': -1 }); this.#meta = new grpc.Metadata(); if (r.token) this.#meta.set('authorization', `Bearer ${r.token}`);
    const last = (s, re) => [...s.matchAll(re)].at(-1); const [, w, h] = last(await this.sh('wm size'), /(\d+)x(\d+)/g).map(Number), density = Number(last(await this.sh('wm density'), /(\d+)/g)[1]) / 160;
    // The emulator's touch counts as a pen: without this the first tap in a field opens a lesson in handwriting instead of the keyboard.
    await this.sh('settings put secure stylus_handwriting_enabled 0').catch(() => {});
    this.now = { id: d.id, platform: 'android', name: d.name, os: d.os, width: Math.round(w / density), height: Math.round(h / density), scale: density }; this.emit('change'); this.stream(); return this.now;
  }
  release() { this.stop(); this.#client?.close(); this.#client = null; this.#finger = false; this.frame = null; const had = this.now; this.now = null; this.#serial = ''; if (had) this.emit('change'); }
  async off() { const s = this.#serial; if (!s) return; this.release(); await adb(s, ['emu', 'kill']); for (let i = 0; i < 50 && running().some(r => r.serial === s); i++) await wait(200); this.emit('change'); }
  need() { if (!this.now || !this.#client) throw fail('No phone is on. POST /api/boot first.', 409); return this.#client; }
  sh(command, o) { return adb(this.#serial, ['shell', command], o); }
  #ask(method, body) { return new Promise((ok, no) => { if (!this.#client) return no(fail('The phone was closed.', 409)); this.#client[method](body, this.#meta, { deadline: Date.now() + 30_000 }, (e, v) => e ? no(fail(e.details || e.message, 500)) : ok(v)); }); }

  // Both sides are needed: with one of them left out the emulator sends every pixel.
  #size(k) { return { format: 'PNG', width: Math.round(this.now.width * k), height: Math.round(this.now.height * k) }; }
  stream() {
    if (this.#video || !this.#client || !this.now || !this.watchers) return; const v = this.#video = this.#client.streamScreenshot(this.#size(1.5), this.#meta);
    v.on('data', d => { const f = d.image; if (!f?.length || this.#video !== v || (this.frame && f.equals(this.frame))) return; this.frame = f; this.emit('frame', f); });
    let over = false; const again = () => { if (over || this.#video !== v) return; over = true; this.#video = null; this.alive().then(on => { if (on) setTimeout(() => this.stream(), 1000); else this.release(); }); }; v.on('error', again); v.on('end', again);
  }
  async alive() { return !!this.now && running().some(r => r.serial === this.#serial); }
  stop() { const v = this.#video; this.#video = null; if (v) { v.on('error', () => {}); v.cancel(); } }

  // ── Hands. Gestures go one after the other, never into each other. ──
  #one(job) { const j = this.#turn.then(job); this.#turn = j.catch(() => {}); return j; }
  #touch(x, y, down) { const k = this.now.scale; return this.#ask('sendTouch', { touches: [{ x: Math.round(x * k), y: Math.round(y * k), identifier: 0, pressure: down ? 1 : 0, expiration: 'NEVER_EXPIRE' }] }); }
  tap(x, y, hold = .06) { this.at(x, y); return this.#one(async () => { await this.#touch(x, y, true); await wait(Math.min(Math.max(hold, .02), 10) * 1000); await this.#touch(x, y, false); }); }
  swipe(from, to, seconds = .35) {
    this.at(...from); this.at(...to); const ms = Math.min(Math.max(seconds, .05), 10) * 1000;
    return this.#one(async () => { const t0 = performance.now(); await this.#touch(...from, true); for (;;) { const p = (performance.now() - t0) / ms; if (p >= 1) break; await this.#touch(from[0] + (to[0] - from[0]) * p, from[1] + (to[1] - from[1]) * p, true); await wait(7); } await this.#touch(...to, true); await this.#touch(...to, false); });
  }
  #code(n, times = 1) { this.need(); return this.#one(() => this.sh(`input keyevent ${Array(times).fill(n).join(' ')}`)); }
  button(name) { const b = BUTTONS[name]; if (!b) throw fail(`button is one of: ${Object.keys(BUTTONS).join(', ')}`); return this.#code(b); }
  key(name, times = 1) { const c = typeof name === 'number' ? name : KEYS[name]; if (!c) throw fail(`key is one of: ${Object.keys(KEYS).join(', ')}`); return this.#code(c, Math.min(Math.max(times | 0, 1), 200)); }
  /** Pasted: `input text` knows only plain English letters. */
  async type(text) { this.need(); for (const [i, p] of String(text ?? '').split('\n').entries()) { if (i) await this.key('enter'); if (!p) continue; await this.#ask('setClipboard', { text: p }); await wait(150); await this.#code(279); await wait(150); } }
  finger(phase, x, y) { this.at(x, y); if (phase !== 'down' && !this.#finger) return; this.#finger = phase !== 'up'; this.#touch(x, y, phase !== 'up').catch(() => {}); }

  // ── Eyes ──
  async tree() {
    for (let i = 0; ; i++) { const x = await adb(this.#serial, ['exec-out', 'uiautomator dump /dev/tty'], { timeout: 20_000 }).catch(e => { if (i > 1) throw e; return ''; }); if (x.includes('<hierarchy')) return tree(x, this.now.scale); if (i > 2) throw fail('The screen could not be read: it never stood still. Use /api/look.', 503); await wait(300); }
  }
  async apps() {
    this.need(); const l = await this.sh('cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER'), own = new Set([...(await this.sh('pm list packages -3')).matchAll(/package:(\S+)/g)].map(m => m[1])), run = new Set((await this.sh('ps -A -o NAME')).split(/\s+/));
    return [...new Set([...l.matchAll(/^\s*([\w.]+)\/\S+$/gm)].map(m => m[1]))].map(id => ({ id, name: title(id), own: own.has(id), running: run.has(id) })).sort((a, b) => b.own - a.own || a.name.localeCompare(b.name));
  }
  async shot(to, full) { const v = await this.#ask('getScreenshot', full ? { format: 'PNG' } : this.#size(1)); fs.writeFileSync(to, v.image); }
  install(file) { if (!/\.apk$/i.test(file)) throw fail('For Android, app is an .apk'); return adb(this.#serial, ['install', '-r', '-t', '-d', file], { timeout: 240_000 }); }
  async launch(app, fresh) {
    const a = quote(app); if (fresh) await this.sh(`am force-stop ${a}`); const it = (await this.sh(`cmd package resolve-activity --brief -c android.intent.category.LAUNCHER ${a}`)).trim().split('\n').at(-1); if (!it.includes('/')) throw fail(`Not installed: ${app}`, 404); await this.sh(`am start -n ${quote(it.trim())}`);
  }
  close(app) { return this.sh(`am force-stop ${quote(app)}`); }
  async open(url) { const r = await this.sh(`am start -a android.intent.action.VIEW -d ${quote(url)}`); if (/Error:/.test(r)) throw fail(/Error:.*/.exec(r)[0]); }
  async appearance(mode) { if (mode) await this.sh(`cmd uimode night ${mode === 'dark' ? 'yes' : 'no'}`); return /yes/.test(await this.sh('cmd uimode night')) ? 'dark' : 'light'; }
  async logs(app, s) { const pid = (await this.sh(`pidof -s ${quote(app)}`).catch(() => '')).trim(); if (!pid) throw fail(`Not running: ${app}`, 404); return this.sh(`logcat -d --pid=${pid} -T ${Math.floor(Date.now() / 1000 - s)}.000`); }
}
const title = id => { const p = id.split('.').filter(x => !/^(com|org|net|android|google|apps?|mobile)$/.test(x)).at(-1) || id.split('.').at(-1); return p.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ').replace(/^./, c => c.toUpperCase()); };
const KIND = { EditText: 'TextField', AutoCompleteTextView: 'TextField', TextView: 'StaticText', ImageButton: 'Button', ImageView: 'Image', SeekBar: 'Slider', SwitchCompat: 'Switch' };
/** What uiautomator says, in the words the iOS side uses, in points. */
export function tree(xml, k) {
  const plain = s => s.replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10))).replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const root = { type: 'Application', frame: { x: 0, y: 0, width: 1, height: 1 }, children: [] }, path = [root];
  for (const m of xml.matchAll(/<node\b((?:\s[\w:-]+="[^"]*")*)\s*(\/?)>|<\/node>/g)) {
    if (m[0] === '</node>') { path.pop(); continue; } const a = Object.fromEntries([...m[1].matchAll(/([\w:-]+)="([^"]*)"/g)].map(x => [x[1], plain(x[2])]));
    const [x1, y1, x2, y2] = (a.bounds?.match(/-?\d+/g) || [0, 0, 0, 0]).map(Number), raw = (a.class || '').split('.').pop(), field = KIND[raw] === 'TextField', type = KIND[raw] || (a.clickable === 'true' && /Group|View|Layout/.test(raw) ? 'Button' : raw), on = a.checkable === 'true' ? a.checked === 'true' ? '1' : '0' : '';
    const n = { type, AXLabel: a['content-desc'] || (field ? a.hint : a.text) || '', AXValue: field ? a.text === a.hint ? '' : a.text : on, AXUniqueId: a['resource-id'] || '', enabled: a.enabled !== 'false', frame: { x: x1 / k, y: y1 / k, width: (x2 - x1) / k, height: (y2 - y1) / k }, children: [] };
    path.at(-1).children.push(n); if (!m[2]) path.push(n);
  } return root;
}
