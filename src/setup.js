// Android on Windows, without Android Studio and without Java: the three pieces a phone needs, straight from Google. The versions are fixed and
// checked, and nothing updates by itself: what works today works tomorrow. An SDK that is there already is used, and only gets what it lacks.
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { fail, run } from './phone.js'; import { hasImage, sdk } from './android.js';

const FROM = 'https://dl.google.com/android/repository/', IMAGE = 'system-images/android-36/google_apis';
export const LICENCE = 'https://developer.android.com/studio/terms';
export const PIECES = [
  { name: 'adb', url: 'platform-tools_r37.0.3-win.zip', size: 8188601, sha1: '7fea85bc18d0480bc81d3603952d666f49496e5a', top: 'platform-tools', into: '', has: root => fs.existsSync(path.join(root, 'platform-tools', 'adb.exe')) },
  { name: 'Emulator', url: 'emulator-windows_x64-16970787.zip', size: 456613348, sha1: '7599293267e61ce67423f87848ff8219da09258b', top: 'emulator', into: '', has: root => fs.existsSync(path.join(root, 'emulator', 'emulator.exe')) },
  { name: 'Android 16', url: 'sys-img/google_apis/x86_64-36_r07.zip', size: 1895447397, sha1: 'c6bf44bdcd885bb902b4ba752d111a073ad7a817', top: 'x86_64', into: IMAGE, has: hasImage },
];
export const possible = process.platform === 'win32' && process.arch === 'x64';
/** Where it goes: the SDK that is there, or the place where Android Studio would look for it too. */
const home = () => sdk() || process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Android', 'Sdk');
export const missing = () => possible ? PIECES.filter(p => !p.has(home())) : [];

let now = null, job = null, error = '';
/** For the page: what is missing, how far it is, and what went wrong. */
export const setup = () => { if (!possible) return null; const l = missing(); return l.length || now ? { bytes: l.reduce((n, p) => n + p.size, 0), licence: LICENCE, ...now && { now }, ...error && { error } } : null; };
export const sha1 = async file => { const h = createHash('sha1'); for await (const b of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(b); return h.digest('hex'); };

/** A whole file, going on where an earlier try stopped. */
export async function fetchTo(url, file, size, heard = () => {}) {
  for (let i = 0; ; i++) {
    let have = fs.existsSync(file) ? fs.statSync(file).size : 0; if (have === size) return; if (have > size) { fs.rmSync(file); have = 0; }
    const stop = new AbortController(); let quiet; const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => stop.abort(Error('no answer')), 30_000); };
    try {
      alive(); const r = await fetch(url, { headers: have ? { range: `bytes=${have}-` } : {}, signal: stop.signal }); if (!r.ok) throw Error(`HTTP ${r.status}`); if (have && r.status !== 206) have = 0;
      const f = await fs.promises.open(file, have ? 'a' : 'w'); try { for await (const b of r.body) { alive(); await f.writeFile(b); have += b.length; heard(have); } } finally { await f.close(); }
      if (have === size) return; throw Error('the line was cut');
    } catch (e) { if (i >= 5) throw fail(`The download did not finish: ${e.message}. Start it again and it goes on from there.`, 502); await new Promise(r => setTimeout(r, 1500 * (i + 1))); } finally { clearTimeout(quiet); }
  }
}
async function all(tell) {
  const root = home(), todo = missing(), total = todo.reduce((n, p) => n + p.size, 0), hold = path.join(root, '.dispatch-sim'); fs.mkdirSync(hold, { recursive: true });
  // The pictures of Android are big once they are unpacked.
  const free = fs.statfsSync(root), room = free.bavail * free.bsize; if (room < total * 5) throw fail(`Too little room on ${path.parse(root).root} for Android: about ${Math.ceil(total * 5 / 1e9)} GB are needed, ${Math.floor(room / 1e9)} GB are free.`, 507);
  let before = 0, last = 0; const say = (step, name, bytes) => { now = { step, name, bytes, total }; if (Date.now() - last > 400 || step !== 'download') { last = Date.now(); tell(); } };
  for (const p of todo) {
    const zip = path.join(hold, path.basename(p.url)), out = path.join(hold, `${p.top}-new`), end = path.join(root, p.into, p.top); say('download', p.name, before); await fetchTo(FROM + p.url, zip, p.size, n => say('download', p.name, before + n)); before += p.size;
    say('unpack', p.name, before); if (await sha1(zip) !== p.sha1) { fs.rmSync(zip); throw fail(`${p.name} did not arrive as Google made it. Start it again.`, 502); }
    fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); await run(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', out], { timeout: 900_000 });
    // Put in its place only when it is whole, so a broken try never looks like a phone.
    fs.mkdirSync(path.dirname(end), { recursive: true }); fs.rmSync(end, { recursive: true, force: true }); fs.renameSync(path.join(out, p.top), end); fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(zip);
  }
  // The emulator takes a folder for an SDK only when this one is there.
  fs.mkdirSync(path.join(root, 'platforms'), { recursive: true }); fs.rmSync(hold, { recursive: true, force: true }); return root;
}
/** Asked twice, it is done once. */
export function install(tell = () => {}) {
  if (!possible) throw fail('This sets Android up on Windows (x64) only. Read GET /help, ANDROID.', 501);
  if (!job) { error = ''; job = all(tell).catch(e => { error = e.message; throw e; }).finally(() => { now = null; job = null; tell(); }); } return job;
}
