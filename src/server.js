// The page, the picture and the local API.
import http from 'node:http'; import os from 'node:os'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { family, latest, prepare, release, room, seat, wakeAll } from './rooms.js'; import { fail, find, motion, pick, run, seen } from './phone.js'; import { HELP } from './help.js'; import { cut, lines, names, tail } from './brief.js'; import { LICENCE, setup } from './setup.js';

const PORT = Number(process.env.SIM_PORT) || 3280, PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`, `[::1]:${PORT}`]), KIND = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const words = s => { const t = String(s || '').trim(); if (!t) throw fail('Something is missing: read GET /help'); return t; };
const file = (p, ext) => { if (!path.isAbsolute(p || '') || (ext && path.extname(p).toLowerCase() !== ext)) throw fail(`"to" is a full path that ends in ${ext}`); return p; };
async function look(r, to, size) { await r.boot(); fs.mkdirSync(path.dirname(to), { recursive: true }); await r.phone.shot(to, size === 'full'); }
async function spot(r, b) {
  if (b.label == null && b.id == null) return { x: Number(b.x), y: Number(b.y), name: `${b.x}, ${b.y}` };
  const end = Date.now() + Math.min(Number(b.wait ?? 3), 60) * 1000; let list;
  do { list = seen(await r.phone.tree()); const e = find(list, b); if (e) return { x: e.x, y: e.y, name: e.label || e.id }; await new Promise(r => setTimeout(r, 300)); } while (Date.now() < end);
  throw fail(`Not on the screen: ${b.label ?? b.id}. There is: ${names(list)}`, 404);
}

/** Looked up when it is needed: on Windows it may have been installed after this tool started, and then only its usual places know it. */
const ffmpeg = () => { const n = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg', links = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links'); return ['/opt/homebrew/bin', '/usr/local/bin', ...(process.env.PATH || '').split(path.delimiter), links].filter(d => d && path.isAbsolute(d)).map(d => path.join(d, n)).find(f => fs.existsSync(f)); };
/** An animation as one picture: the frames side by side, in order, and the numbers that say how smooth it was. */
async function film(b, by, r) {
  const d = await r.boot(), to = file(b.to, '.png'), ms = Math.min(Math.max((Number(b.seconds) || 1.2) * 1000, 200), 10_000), n = Math.min(Math.max(Number(b.frames) || 12, 2), 24); const FFMPEG = ffmpeg(); if (!FFMPEG) throw fail(`ffmpeg is missing. Install it with: ${process.platform === 'win32' ? 'winget install Gyan.FFmpeg' : 'brew install ffmpeg'}`, 503);
  const name = b.do && `/api/${b.do.action}`; if (b.do && !['tap', 'swipe', 'key', 'button', 'launch', 'open', 'type', 'look-mode'].includes(b.do.action)) throw fail('do.action is tap, swipe, key, button, launch, open, type or look-mode');
  // The place is looked up before the film starts, so the film begins with the touch.
  let step = b.do; if (step?.action === 'tap') { const p = await spot(r, step); step = { action: 'tap', x: p.x, y: p.y, hold: step.hold }; } by('Filming');
  const { shots, acted } = await r.phone.film(ms, step && (() => POST[name](step, by, r))); const facts = motion(shots, acted), act = shots.filter(s => s.t >= acted), list = pick(act.length ? [shots.filter(s => s.t < acted).at(-1) || act[0], ...act.slice(0, act.length)] : shots, n);
  const kind = list[0]?.jpeg[0] === 0x89 ? 'png' : 'jpg', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsim-')); try {
    list.forEach((s, i) => fs.writeFileSync(path.join(dir, `${String(i).padStart(3, '0')}.${kind}`), s.jpeg)); const cols = Math.min(list.length, 6), rows = Math.ceil(list.length / cols); fs.mkdirSync(path.dirname(to), { recursive: true });
    await run(FFMPEG, ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, `%03d.${kind}`), '-vf', `scale=${Math.round(1500 / cols / 2) * 2}:-2,tile=${cols}x${rows}:padding=8:color=0x3a3a3d`, '-frames:v', '1', to]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return { ok: true, to, at: list.map(s => Math.max(0, Math.round(s.t - acted))), ...facts, width: d.width, height: d.height };
}

const GET = {
  '/api/state': async (q, r) => { const s = await r.state(); return q.get('full') === '1' ? s : { ok: true, project: s.project, device: s.device, ...s.starting && { starting: s.starting.name }, devices: s.devices.map(d => `${d.name} (${d.os})${d.booted ? ', on' : ''}${d.project ? `, used by ${d.project}` : ''}`) }; }, '/api/apps': async (q, r) => { await r.boot(); return { ok: true, apps: await r.phone.apps() }; },
  '/api/screen': async (q, r) => { await r.boot(); const l = seen(await r.phone.tree(), q.get('all') === '1'); return { ok: true, width: r.phone.now.width, height: r.phone.now.height, ...q.get('full') === '1' || q.get('all') === '1' ? { elements: l } : lines(l) }; },
  '/api/logs': async (q, r) => { await r.boot(); const app = words(q.get('app')).replace(/["\\]/g, ''), s = Math.min(Math.max(Number(q.get('seconds')) || 30, 1), 600);
    const t = await r.phone.logs(app, s); const most = Math.min(Number(q.get('lines')) || 40, 2000), has = (q.get('has') || '').toLowerCase(); return { ok: true, ...tail(has ? t.split(/\r?\n/).filter(l => l.toLowerCase().includes(has)).join('\n') : t, { most, wide: q.get('full') === '1' ? 4000 : 220 }) }; },
};
const POST = {
  '/api/boot': async (b, by, r) => ({ ok: true, device: await r.boot(b) }),
  // Google's licence is the user's to accept: the page says so beside its button, an agent has to have asked.
  '/api/setup': async b => { if (b.accept !== true) throw fail(`Ask the user first: this installs Android from Google and accepts its licence, ${LICENCE}. With their OK: {"accept":true}`); const s = setup(); await prepare(); return { ok: true, installed: !!s }; },
  '/api/shutdown': async (b, by, r) => { await r.off(); return { ok: true }; },
  '/api/look': async (b, by, r) => { const to = file(b.to, '.png'); await look(r, to, b.size); by('Looking'); return { ok: true, to, width: r.phone.now.width, height: r.phone.now.height }; },
  '/api/film': film,
  '/api/tap': async (b, by, r) => { await r.boot(); const p = await spot(r, b); by(`Tap: ${p.name}`, p); await r.phone.tap(p.x, p.y, b.hold); return { ok: true, x: p.x, y: p.y }; },
  '/api/swipe': async (b, by, r) => { const d = await r.boot(); const mid = [d.width / 2, d.height / 2], w = d.width * .35, h = d.height * .28; const way = { up: [[mid[0], mid[1] + h], [mid[0], mid[1] - h]], down: [[mid[0], mid[1] - h], [mid[0], mid[1] + h]], left: [[mid[0] + w, mid[1]], [mid[0] - w, mid[1]]], right: [[mid[0] - w, mid[1]], [mid[0] + w, mid[1]]] }[b.direction] || [b.from, b.to];
    if (!way.every(p => Array.isArray(p) && p.length === 2)) throw fail('direction is up, down, left or right; or give from [x,y] and to [x,y]'); by(`Swipe: ${b.direction || 'from here to there'}`, { x: way[0][0], y: way[0][1], to: way[1] }); await r.phone.swipe(way[0].map(Number), way[1].map(Number), b.seconds); return { ok: true }; },
  '/api/type': async (b, by, r) => { await r.boot(); if (b.label != null || b.id != null) { const p = await spot(r, b); by(`Tap: ${p.name}`, p); await r.phone.tap(p.x, p.y); await new Promise(r => setTimeout(r, 600)); } if (b.text) { by('Typing'); await r.phone.type(b.text); } if (b.enter) await r.phone.key('enter'); return { ok: true }; },
  '/api/key': async (b, by, r) => { await r.boot(); by(`Key: ${b.key}`); await r.phone.key(b.key, b.times); return { ok: true }; },
  '/api/button': async (b, by, r) => { await r.boot(); by(`Button: ${b.button}`); await r.phone.button(b.button); return { ok: true }; },
  '/api/install': async (b, by, r) => { await r.boot(); const p = words(b.app); if (!path.isAbsolute(p) || !fs.existsSync(p)) throw fail(`No such app: ${p}`, 404); by('Installing'); await r.phone.install(p); return { ok: true }; },
  '/api/launch': async (b, by, r) => { await r.boot(); const a = words(b.app); if (a.startsWith('-')) throw fail('app is a bundle id, on Android a package name'); by(`Open: ${a}`); await r.phone.launch(a, b.fresh); return { ok: true }; },
  '/api/stop': async (b, by, r) => { await r.boot(); const a = words(b.app); if (a.startsWith('-')) throw fail('app is a bundle id, on Android a package name'); by(`Close: ${a}`); await r.phone.close(a); return { ok: true }; },
  '/api/open': async (b, by, r) => { await r.boot(); const u = words(b.url); if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) throw fail('url starts with its scheme, like https:'); by('Opening a link'); await r.phone.open(u); return { ok: true }; },
  '/api/look-mode': async (b, by, r) => { await r.boot(); const now = await r.phone.appearance(), mode = b.mode === 'toggle' ? now === 'dark' ? 'light' : 'dark' : b.mode; if (!['dark', 'light'].includes(mode)) throw fail('mode is dark, light or toggle'); by(`Appearance: ${mode}`); await r.phone.appearance(mode); return { ok: true, mode }; },
  '/api/turn': async (b, by, r) => { await r.boot(); if (b.to != null && !['upright', 'side'].includes(b.to) || b.to == null && typeof b.open !== 'boolean') throw fail('to is upright or side; for an iPhone Duo also "open": true or false'); if (!r.phone.turn) throw fail('Only an iPhone turns here'); by('Turning'); const d = await r.phone.turn(b); return { ok: true, width: d.width, height: d.height }; },
  '/api/finger': async (b, by, r) => { r.phone?.finger(b.phase, Number(b.x), Number(b.y)); return { ok: true }; },
};

/** Whole pictures, JPEG or PNG, each after its length. A slow reader misses frames and is never behind. */
function stream(r, req, res) {
  const it = r.phone; if (!it) throw fail('No phone is on. POST /api/boot first.', 409); res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }); let missed = false; const send = f => { missed = res.writableLength > 0; if (missed) return; const n = Buffer.alloc(4); n.writeUInt32BE(f.length); res.write(Buffer.concat([n, f])); };
  // What was left out because the line was full comes once it is free, so the last picture is never an old one.
  res.on('drain', () => { if (missed && it.frame) send(it.frame); });
  if (it.frame) send(it.frame); it.on('frame', send); const done = it.watch(); req.on('close', () => { it.removeListener('frame', send); done(); });
}
const send = (res, code, v) => { const text = typeof v === 'string'; res.writeHead(code, { 'content-type': text ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(text ? v : JSON.stringify(v)); };
const body = req => new Promise((ok, no) => { let t = ''; req.setEncoding('utf8'); req.on('data', d => { t += d; if (t.length > 1e6) { no(fail('too much', 413)); req.destroy(); } }); req.on('end', () => { try { const v = JSON.parse(t || '{}'); v && typeof v === 'object' ? ok(v) : no(fail('JSON object expected')); } catch { no(fail('That is no JSON')); } }); });

/** Which page this is. One that stays open for days beside the chat loads itself again when there is a newer one. */
const edition = () => fs.readdirSync(PUBLIC).map(f => `${f}${Math.round(fs.statSync(path.join(PUBLIC, f)).mtimeMs)}`).join();

export const server = http.createServer(async (req, res) => {
  try {
    if (!HOSTS.has(req.headers.host)) return send(res, 403, { ok: false, error: 'wrong host' }); const from = req.headers.origin; if (from && !HOSTS.has(from.replace(/^https?:\/\//, ''))) return send(res, 403, { ok: false, error: 'wrong origin' });
    const u = new URL(req.url, `http://${req.headers.host}`), [, name, rest] = /^\/p\/([^/]+)(\/.*)?$/.exec(u.pathname) || [], p = name ? rest || '/' : u.pathname, r = room(name ? decodeURIComponent(name) : u.searchParams.get('project') || '');
    if (req.method === 'POST') { const f = Object.hasOwn(POST, p) && POST[p]; if (!f) return send(res, 404, { ok: false, error: 'Read GET /help' }); const b = await body(req); return send(res, 200, await f(b, req.headers['x-page'] ? () => {} : r.did, r)); }
    if (req.method !== 'GET') return send(res, 405, { ok: false, error: 'GET or POST' });
    if (p === '/dispatch.json') { const own = seat(r.name ? r : latest() || r), d = own.now; return send(res, 200, { name: 'Simulator', page: '/', icon: '/favicon.svg', panel: `/?panel=1${own.name && `&project=${encodeURIComponent(own.name)}`}`, project: r.name, live: family(own.name).map(x => x.live()).filter(Boolean).sort((a, b) => b.time - a.time).map(({ time, ...l }) => l)[0] || null, ...(d?.width && { fit: { width: d.width, height: d.height, x: 28, y: 166 } }) }); }
    if (p === '/' && !r.name && latest()?.name) { u.searchParams.set('project', latest().name); res.writeHead(302, { location: `/${u.search}`, 'cache-control': 'no-store' }); return res.end(); }
    if (p === '/help') return send(res, 200, HELP(PORT, r.name)); if (p === '/api/stream') return stream(r, req, res);
    if (p === '/api/events') { res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.watching.add(res); const lead = () => { const to = seat(r); if (to !== r && r.watching.has(res)) res.write(`event: elsewhere\ndata: ${JSON.stringify({ project: to.name, now: true })}\n\n`); }; res.write(`event: page\ndata: ${JSON.stringify(edition())}\n\n`); req.on('close', () => r.watching.delete(res)); res.write(`event: state\ndata: ${JSON.stringify(await r.state())}\n\n`); lead(); if (!r.now) wakeAll(r).then(lead, () => {}); return; }
    if (Object.hasOwn(GET, p)) return send(res, 200, await GET[p](u.searchParams, r));
    const f = path.join(PUBLIC, p === '/' ? 'index.html' : path.normalize(p)); if (!f.startsWith(PUBLIC + path.sep) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(res, 404, { ok: false, error: 'Read GET /help' });
    res.writeHead(200, { 'content-type': KIND[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(res);
  } catch (e) { if (!res.headersSent) send(res, e.status || 500, { ok: false, error: cut(e.message, 700) }); else res.end(); }
});
const end = () => { release(); process.exit(0); }; process.on('SIGINT', end); process.on('SIGTERM', end); process.on('SIGHUP', end); process.on('exit', () => { release(); });
if (process.argv[1] === fileURLToPath(import.meta.url)) server.listen(PORT, '127.0.0.1', async () => {
  console.log(`Simulator: http://127.0.0.1:${PORT}`);
});
