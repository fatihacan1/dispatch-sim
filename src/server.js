// The page, the picture and the local API.
import http from 'node:http'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { Ios, devices as iosDevices } from './ios.js'; import { Android, devices as androidDevices } from './android.js'; import { fail, find, motion, pick, run, seen } from './phone.js'; import { HELP } from './help.js';

const PORT = Number(process.env.SIM_PORT) || 3280, PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, `[::1]:${PORT}`]), KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const ios = new Ios(), android = new Android(), listeners = new Set(); let phone = ios, last = null, starting = null;
const devices = async () => (await Promise.all([iosDevices().catch(() => []), androidDevices().catch(() => [])])).flat().sort((a, b) => b.booted - a.booted);
const tell = (event, data) => { for (const r of listeners) r.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };
const state = async () => ({ ok: true, companion: ios.companion || android.companion, device: phone.now, starting, devices: await devices() });
const news = async () => tell('state', await state());
for (const p of [ios, android]) { p.on('starting', d => { starting = { name: d.name, platform: d.platform }; news(); }); p.on('change', () => { if (p === phone) starting = null; news(); }); }
/** What an agent did last: Dispatch offers the live view while it is fresh, and the page shows where it touched. */
const did = (step, at) => { last = { step, time: Date.now() }; tell('did', { step, at }); };
const live = () => phone.now && last && Date.now() - last.time < 90_000 ? { id: phone.now.id, title: phone.now.name, step: last.step, quiet: true } : null;

/** One phone at a time: the other kind is let go, and stays on. */
async function use(d) { const next = d.platform === 'android' ? android : ios; if (next !== phone) { const old = phone; starting = { name: d.name, platform: d.platform }; phone = next; old.release(); } return phone.use(d.id).catch(e => { starting = null; news(); throw e; }); }
async function boot(b) {
  const all = await devices(), kind = b.platform && all.filter(d => d.platform === b.platform), d = b.device ? all.find(x => x.id === b.device) || all.find(x => x.name === b.device) : (kind || all)[0];
  if (d) return use(d); if (b.device) throw fail(`No such phone: ${b.device}`, 404); throw fail('No phone is installed. For iOS: Xcode, Settings, Components. For Android: GET /help, ANDROID.', 503);
}
const on = async () => phone.now || boot({});
const words = s => { const t = String(s || '').trim(); if (!t) throw fail('Something is missing: read GET /help'); return t; };
const file = (p, ext) => { if (!path.isAbsolute(p || '') || (ext && path.extname(p).toLowerCase() !== ext)) throw fail(`"to" is a full path that ends in ${ext}`); return p; };
async function look(to, size) {
  await on(); fs.mkdirSync(path.dirname(to), { recursive: true }); await phone.shot(to, size === 'full');
}
async function spot(b) {
  if (b.label == null && b.id == null) return { x: Number(b.x), y: Number(b.y), name: `${b.x}, ${b.y}` };
  const end = Date.now() + Math.min(Number(b.wait ?? 3), 60) * 1000; let list;
  do { list = seen(await phone.tree()); const e = find(list, b); if (e) return { x: e.x, y: e.y, name: e.label || e.id }; await new Promise(r => setTimeout(r, 300)); } while (Date.now() < end);
  throw fail(`Not on the screen: ${b.label ?? b.id}. There is: ${list.map(e => e.label).filter(Boolean).slice(0, 25).join(' | ')}`, 404);
}

const FFMPEG = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg'].find(f => fs.existsSync(f));
/** An animation as one picture: the frames side by side, in order, and the numbers that say how smooth it was. */
async function film(b, by) {
  const d = await on(), to = file(b.to, '.png'), ms = Math.min(Math.max((Number(b.seconds) || 1.2) * 1000, 200), 10_000), n = Math.min(Math.max(Number(b.frames) || 12, 2), 24); if (!FFMPEG) throw fail('ffmpeg is missing. Install it with: brew install ffmpeg', 503);
  const name = b.do && `/api/${b.do.action}`; if (b.do && !['tap', 'swipe', 'key', 'button', 'launch', 'open', 'type', 'look-mode'].includes(b.do.action)) throw fail('do.action is tap, swipe, key, button, launch, open, type or look-mode');
  // The place is looked up before the film starts, so the film begins with the touch.
  let step = b.do; if (step?.action === 'tap') { const p = await spot(step); step = { action: 'tap', x: p.x, y: p.y, hold: step.hold }; } by('Filming');
  const { shots, acted } = await phone.film(ms, step && (() => POST[name](step, by))); const facts = motion(shots, acted), act = shots.filter(s => s.t >= acted), list = pick(act.length ? [shots.filter(s => s.t < acted).at(-1) || act[0], ...act.slice(0, act.length)] : shots, n);
  const kind = list[0]?.jpeg[0] === 0x89 ? 'png' : 'jpg', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsim-')); try {
    list.forEach((s, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.${kind}`), s.jpeg)); const cols = Math.min(list.length, 6), rows = Math.ceil(list.length / cols); fs.mkdirSync(path.dirname(to), { recursive: true });
    await run(FFMPEG, ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, `%03d.${kind}`), '-vf', `scale=${Math.round(1500 / cols / 2) * 2}:-2,tile=${cols}x${rows}:padding=8:color=0x3a3a3d`, '-frames:v', '1', to]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { ok: true, to, at: list.map(s => Math.max(0, Math.round(s.t - acted))), ...facts, width: d.width, height: d.height };
}

const GET = {
  '/api/state': state, '/api/apps': async () => { await on(); return { ok: true, apps: await phone.apps() }; },
  '/api/screen': async q => { await on(); return { ok: true, width: phone.now.width, height: phone.now.height, elements: seen(await phone.tree(), q.get('all') === '1') }; },
  '/api/logs': async q => { await on(); const app = words(q.get('app')).replace(/["\\]/g, ''), s = Math.min(Math.max(Number(q.get('seconds')) || 30, 1), 600);
    const t = await phone.logs(app, s); return { ok: true, lines: t.split('\n').slice(-Math.min(Number(q.get('lines')) || 200, 2000)) }; },
};
const POST = {
  '/api/boot': async b => ({ ok: true, device: b.device || b.platform ? await boot(b) : await on() }),
  '/api/shutdown': async () => { await phone.off(); return { ok: true }; },
  '/api/look': async (b, by) => { const to = file(b.to, '.png'); await look(to, b.size); by('Looking'); return { ok: true, to, width: phone.now.width, height: phone.now.height }; },
  '/api/film': film,
  '/api/tap': async (b, by) => { await on(); const p = await spot(b); by(`Tap: ${p.name}`, p); await phone.tap(p.x, p.y, b.hold); return { ok: true, x: p.x, y: p.y }; },
  '/api/swipe': async (b, by) => { const d = await on(); const mid = [d.width / 2, d.height / 2], w = d.width * .35, h = d.height * .28; const way = { up: [[mid[0], mid[1] + h], [mid[0], mid[1] - h]], down: [[mid[0], mid[1] - h], [mid[0], mid[1] + h]], left: [[mid[0] + w, mid[1]], [mid[0] - w, mid[1]]], right: [[mid[0] - w, mid[1]], [mid[0] + w, mid[1]]] }[b.direction] || [b.from, b.to];
    if (!way.every(p => Array.isArray(p) && p.length === 2)) throw fail('direction is up, down, left or right; or give from [x,y] and to [x,y]'); by(`Swipe: ${b.direction || 'from here to there'}`, { x: way[0][0], y: way[0][1], to: way[1] }); await phone.swipe(way[0].map(Number), way[1].map(Number), b.seconds); return { ok: true }; },
  '/api/type': async (b, by) => { await on(); if (b.label != null || b.id != null) { const p = await spot(b); by(`Tap: ${p.name}`, p); await phone.tap(p.x, p.y); await new Promise(r => setTimeout(r, 600)); } if (b.text) { by('Typing'); await phone.type(b.text); } if (b.enter) await phone.key('enter'); return { ok: true }; },
  '/api/key': async (b, by) => { await on(); by(`Key: ${b.key}`); await phone.key(b.key, b.times); return { ok: true }; },
  '/api/button': async (b, by) => { await on(); by(`Button: ${b.button}`); await phone.button(b.button); return { ok: true }; },
  '/api/install': async (b, by) => { await on(); const p = words(b.app); if (!path.isAbsolute(p) || !fs.existsSync(p)) throw fail(`No such app: ${p}`, 404); by('Installing'); await phone.install(p); return { ok: true }; },
  '/api/launch': async (b, by) => { await on(); const a = words(b.app); if (a.startsWith('-')) throw fail('app is a bundle id, on Android a package name'); by(`Open: ${a}`); await phone.launch(a, b.fresh); return { ok: true }; },
  '/api/stop': async (b, by) => { await on(); const a = words(b.app); if (a.startsWith('-')) throw fail('app is a bundle id, on Android a package name'); by(`Close: ${a}`); await phone.close(a); return { ok: true }; },
  '/api/open': async (b, by) => { await on(); const u = words(b.url); if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) throw fail('url starts with its scheme, like https:'); by('Opening a link'); await phone.open(u); return { ok: true }; },
  '/api/look-mode': async (b, by) => { await on(); const now = await phone.appearance(), mode = b.mode === 'toggle' ? now === 'dark' ? 'light' : 'dark' : b.mode; if (!['dark', 'light'].includes(mode)) throw fail('mode is dark, light or toggle'); by(`Appearance: ${mode}`); await phone.appearance(mode); return { ok: true, mode }; },
  '/api/finger': async b => { phone.finger(b.phase, Number(b.x), Number(b.y)); return { ok: true }; },
};

/** Whole pictures, JPEG or PNG, each after its length. A slow reader misses frames and is never behind. */
function stream(req, res) {
  const it = phone; res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }); let missed = false; const send = f => { missed = res.writableLength > 0; if (missed) return; const n = Buffer.alloc(4); n.writeUInt32BE(f.length); res.write(Buffer.concat([n, f])); };
  // What was left out because the line was full comes once it is free, so the last picture is never an old one.
  res.on('drain', () => { if (missed && it.frame) send(it.frame); });
  if (it.frame) send(it.frame); it.on('frame', send); const done = it.watch(); req.on('close', () => { it.removeListener('frame', send); done(); });
}
const send = (res, code, v) => { const text = typeof v === 'string'; res.writeHead(code, { 'content-type': text ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(text ? v : JSON.stringify(v)); };
const body = req => new Promise((ok, no) => { let t = ''; req.setEncoding('utf8'); req.on('data', d => { t += d; if (t.length > 1e6) { no(fail('too much', 413)); req.destroy(); } }); req.on('end', () => { try { const v = JSON.parse(t || '{}'); v && typeof v === 'object' ? ok(v) : no(fail('JSON object expected')); } catch { no(fail('That is no JSON')); } }); });

export const server = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return send(res, 403, { ok: false, error: 'wrong host' }); const from = req.headers.origin; if (from && !HOSTS.has(from.replace(/^https?:\/\//, ''))) return send(res, 403, { ok: false, error: 'wrong origin' });
    const u = new URL(req.url, `http://${req.headers.host}`), p = u.pathname;
    if (req.method === 'POST') { const f = Object.hasOwn(POST, p) && POST[p]; if (!f) return send(res, 404, { ok: false, error: 'Read GET /help' }); const b = await body(req); return send(res, 200, await f(b, req.headers['x-page'] ? () => {} : did)); }
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'GET or POST' });
    if (p === '/dispatch.json') return send(res, 200, { name: 'Simulator', page: '/', icon: '/favicon.svg', panel: '/?panel=1', live: live(), ...(phone.now?.width && { fit: { width: phone.now.width, height: phone.now.height, x: 28, y: 166 } }) });
    if (p === '/help') return send(res, 200, HELP(PORT)); if (p === '/api/stream') return stream(req, res);
    if (p === '/api/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); listeners.add(res); req.on('close', () => listeners.delete(res)); res.write(`event: state\ndata: ${JSON.stringify(await state())}\n\n`); return; }
    if (Object.hasOwn(GET, p)) return send(res, 200, await GET[p](u.searchParams));
    const f = path.join(PUBLIC, p === '/' ? 'index.html' : path.normalize(p)); if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { ok: false, error: 'Read GET /help' });
    res.writeHead(200, { 'content-type': KIND[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(res);
  } catch (e) { if (!res.headersSent) send(res, e.status || 500, { ok: false, error: e.message }); else res.end(); }
});
const end = () => { ios.release(); android.release(); process.exit(0); }; process.on('SIGINT', end); process.on('SIGTERM', end); process.on('SIGHUP', end); process.on('exit', () => { ios.release(); android.release(); });
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, '127.0.0.1', async () => {
  console.log(`Simulator: http://127.0.0.1:${PORT}`);
  // One that is already on is there at once; none is started without being asked for.
  const d = (await devices()).find(x => x.booted); if (d) use(d).catch(e => console.log(e.message));
});
