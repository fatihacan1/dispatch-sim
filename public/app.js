import { pal } from './pal.js';
const $ = s => document.querySelector(s), query = new URLSearchParams(location.search), tr = query.get('lang') === 'tr'; document.documentElement.lang = tr ? 'tr' : 'en';
const T = tr ? { 'Over to %': 'Geçiliyor: %', 'The first start takes a minute or two.': 'İlk açılış bir iki dakika sürebilir.', Back: 'Geri', 'Goes back': 'Geri dönüyor', Home: 'Ana ekran', Apps: 'Uygulamalar', 'Light or dark': 'Açık ya da koyu', Lock: 'Kilitle', Start: 'Başlat', 'Starting…': 'Açılıyor…', 'No simulator is on': 'Açık simülatör yok', 'It starts here, beside the chat.': 'Burada, sohbetin yanında açılır.', 'Turn off': 'Kapat', on: 'açık', 'Something is missing': 'Bir şey eksik', 'The live picture needs idb_companion. In a terminal: brew install facebook/fb/idb-companion': 'Canlı görüntü için idb_companion gerekli. Terminalde: brew install facebook/fb/idb-companion', 'No phone is installed. For an iPhone: Xcode, Settings, Components. For Android, ask an agent to set it up.': 'Kurulu telefon yok. iPhone için: Xcode, Settings, Components. Android için bir ajandan kurmasını iste.', 'Android is not installed yet': 'Android henüz kurulu değil', 'A real Android phone, here beside the chat. % GB come from Google; Android Studio is not needed.': 'Sohbetin yanında gerçek bir Android telefon. Google’dan % GB iner; Android Studio gerekmez.', 'Install Android': 'Android’i kur', 'Installing Android': 'Android kuruluyor', '% of # GB': '% / # GB', 'Unpacking: %': 'Paket açılıyor: %', 'With it you accept': 'Kurarak kabul edersin:', 'Google’s licence for the Android SDK': 'Google’ın Android SDK lisansı', 'No phone is installed. Ask an agent to set Android up.': 'Kurulu telefon yok. Bir ajandan Android kurmasını iste.',
  'The tool does not answer': 'Araç yanıt vermiyor', 'It connects again by itself.': 'Kendiliğinden yeniden bağlanır.', Device: 'Cihaz',
  'Looks at the screen': 'Ekrana bakıyor', Types: 'Yazıyor', 'Turns the phone': 'Telefonu döndürüyor', 'Watches the animation': 'Animasyonu izliyor', Installs: 'Kuruyor', 'Opens a link': 'Bağlantı açıyor', 'Taps %': '% düğmesine dokunuyor', 'Taps the screen': 'Ekrana dokunuyor', 'Swipes up': 'Yukarı kaydırıyor', 'Swipes down': 'Aşağı kaydırıyor', 'Swipes left': 'Sola kaydırıyor', 'Swipes right': 'Sağa kaydırıyor', Swipes: 'Kaydırıyor', 'Presses %': '% tuşuna basıyor', 'Goes to the Home Screen': 'Ana ekrana dönüyor', 'Locks the phone': 'Telefonu kilitliyor', 'Opens %': '% açılıyor', 'Closes %': '% kapanıyor', 'Turns dark': 'Karanlığa geçiyor', 'Turns light': 'Aydınlığa geçiyor' } : {};
const t = s => T[s] ?? s; const screen = $('#screen'), ink = screen.getContext('2d', { alpha: false }), phone = $('#phone'), menu = $('#menu');
let now = { devices: [] }, stream = null, picture = false, lost = false, edition = '';
/** Which project this page belongs to: Dispatch says it; without it, the room of whoever says none. */
let project = (query.get('project') || '').toLowerCase(), at = '', events = null, touched = 0, came = 0, own = 0; const root = n => n.replace(/-(android|ios|duo|ipad|tester|test|\d+)$/, '');
const post = async (p, v = {}) => { const r = await fetch(at + p, { method: 'POST', headers: { 'x-page': '1' }, body: JSON.stringify(v) }); const j = await r.json(); if (!j.ok) throw Error(j.error); return j; };
const lamp = pal($('#pal')), line = $('#did p');
/** The words under the lantern: the old ones go up, the new ones come from below. */
const words = text => { if (line.lastElementChild?.textContent !== text) { for (const o of line.children) { o.className = 'out'; o.onanimationend = () => o.remove(); } const n = document.createElement('span'); n.textContent = text; line.append(n); } clearTimeout(words.timer); words.timer = setTimeout(() => { for (const o of line.children) { o.className = 'out'; o.onanimationend = () => o.remove(); } }, 3600); };
const say = text => { lamp.do('oops'); words(text); };
const names = new Map(), nameOf = async id => { if (!names.has(id)) try { for (const a of (await (await fetch(at + '/api/apps')).json()).apps) names.set(a.id, a.name); } catch {} return names.get(id) || id.split('.').pop(); };
/** A step as the server says it, to a movement and a sentence. */
async function shown(step) {
  const [a, ...b] = step.split(': '), x = b.join(': '), fill = (s, v) => t(s).replace('%', () => v);
  switch (a) {
    case 'Looking': return ['look', t('Looks at the screen')]; case 'Filming': return ['film', t('Watches the animation'), 0, 5200]; case 'Typing': return ['type', t('Types')]; case 'Installing': return ['install', t('Installs'), 0, 20000]; case 'Opening a link': return ['link', t('Opens a link')];
    case 'Tap': return ['tap', /^[\d., ]*$/.test(x) ? t('Taps the screen') : fill('Taps %', `“${x}”`)]; case 'Swipe': return ['swipe', t(['up', 'down', 'left', 'right'].includes(x) ? `Swipes ${x}` : 'Swipes'), x]; case 'Key': return ['press', fill('Presses %', x)];
    case 'Button': return ['press', x === 'home' ? t('Goes to the Home Screen') : x === 'back' ? t('Goes back') : x === 'lock' ? t('Locks the phone') : fill('Presses %', x)]; case 'Open': return ['open', fill('Opens %', await nameOf(x))]; case 'Close': return ['close', fill('Closes %', await nameOf(x))]; case 'Turning': return ['swipe', t('Turns the phone'), 'left']; case 'Appearance': return ['mode', t(x === 'dark' ? 'Turns dark' : 'Turns light')];
  } return ['look', step];
}
const act = (p, v) => post(p, v).catch(e => say(e.message));
for (const [k, v] of Object.entries({ back: 'Back', home: 'Home', apps: 'Apps', mode: 'Light or dark', lock: 'Lock' })) { const b = $(`[data-do=${k}]`); b.title = t(v); b.ariaLabel = t(v); }

/** The phone that leaves goes to its side, the one that comes does so from the other: iPhones live left, Android right. */
let was = null; const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, side = k => k === 'android' ? 1 : -1, SWING = { duration: 420, easing: 'cubic-bezier(.3, .7, .2, 1)' };
function leave() {
  const g = $('#gone'); if (calm || phone.hidden || !screen.width) return; g.width = screen.width; g.height = screen.height; g.getContext('2d').drawImage(screen, 0, 0); g.style.cssText = `${phone.style.cssText}; left: ${phone.offsetLeft}px; top: ${phone.offsetTop}px`; g.hidden = false;
  g.animate([{}, { transform: `translateX(${side(was?.platform) * 70}%) scale(.86)`, opacity: 0 }], { ...SWING, duration: 320, easing: 'ease-in', fill: 'forwards' }).onfinish = e => { g.hidden = true; e.currentTarget.cancel(); };
}
function come(d) { if (!calm) phone.animate([{ transform: `translateX(${side(d.platform) * 70}%) scale(.86)`, opacity: 0 }, {}], SWING); }
/** Another phone of the same project: the page goes there, and the phones swing past each other when its picture comes. */
function go(to) { project = to; at = to ? `/p/${encodeURIComponent(to)}` : ''; came = Date.now(); names.clear(); events?.close(); listen(); }
/** A phone of the other kind belongs to a room beside this one: an agent at work here keeps the phone it has. */
function choose(d) {
  touched = Date.now(); const kin = n => n && root(n) === root(project), here = now.device?.platform;
  if (project && d.project && kin(d.project)) return go(d.project);
  if (project && here && d.platform !== here) go(now.devices.find(x => x.platform === d.platform && kin(x.project))?.project || `${root(project)}-${d.platform}`);
  act('/api/boot', { device: d.id });
}
function show() {
  const d = now.device, busy = now.starting?.name, to = busy ? now.starting : d;
  if (was && to && to.id !== was.id && (busy || d.id !== was.id)) { leave(); lamp.do('open'); words(t('Over to %').replace('%', () => to.name)); was = null; picture = false; stream?.stop.abort(); stream = null; } phone.hidden = !d || !picture || lost; $('#device span').textContent = d?.name || busy || t('Device'); $('#device b').dataset.kind = to?.platform || ''; $('#device b').ariaLabel = { ios: 'iOS', android: 'Android' }[to?.platform] || ''; $('#device b').hidden = !to; $('#kind').hidden = !busy; $('#kind').dataset.kind = to?.platform || ''; for (const b of document.querySelectorAll('[data-do]')) b.disabled = !d || lost; $('[data-do=back]').hidden = d?.platform !== 'android'; $('#device').disabled = lost || !now.companion;
  const e = $('#empty'), start = $('#start'), none = now.companion && !now.devices.length; e.hidden = !!d && !lost; const [a, b] = lost ? ['The tool does not answer', 'It connects again by itself.'] : !now.companion ? ['Something is missing', 'The live picture needs idb_companion. In a terminal: brew install facebook/fb/idb-companion'] : none ? ['Something is missing', now.system === 'win32' ? 'No phone is installed. Ask an agent to set Android up.' : 'No phone is installed. For an iPhone: Xcode, Settings, Components. For Android, ask an agent to set it up.'] : [busy || 'No simulator is on', busy ? now.starting.platform === 'android' ? 'The first start takes a minute or two.' : '' : 'It starts here, beside the chat.'];
  $('#empty h1').textContent = t(a); $('#empty p').textContent = t(b); start.hidden = lost || !now.companion || none; start.disabled = !!busy; start.textContent = busy ? t('Starting…') : `${t('Start')}: ${now.devices[0]?.name ?? ''}`; $('#far').hidden = $('#terms').hidden = true; if (!lost && !d && now.setup && !now.devices.length) offer(now.setup, start); fit(); if (d && !lost) { if (!busy) was = d; watch(d.id); }
}
/** Windows without Android yet: one button brings it, with how far it is. */
function offer(s, start) {
  const gb = n => (n / 1e9).toLocaleString(document.documentElement.lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), n = s.now, far = $('#far'), terms = $('#terms');
  $('#empty h1').textContent = t(n ? 'Installing Android' : 'Android is not installed yet'); $('#empty p').textContent = n ? n.step === 'unpack' ? t('Unpacking: %').replace('%', () => n.name) : t('% of # GB').replace('%', () => gb(n.bytes)).replace('#', () => gb(n.total)) : s.error || t('A real Android phone, here beside the chat. % GB come from Google; Android Studio is not needed.').replace('%', () => gb(s.bytes));
  start.hidden = !!n; start.disabled = false; start.textContent = t('Install Android'); far.hidden = !n; if (n) far.value = n.bytes / n.total; terms.hidden = !!n; if (!terms.firstChild) { const a = document.createElement('a'); a.href = s.licence; a.target = '_blank'; a.rel = 'noreferrer'; a.textContent = t('Google’s licence for the Android SDK'); terms.append(t('With it you accept'), ' ', a); }
}
/** Drawn at the size it is seen in. Left to the page, a picture made three times smaller loses lines and its letters fray: halved step by step, every pixel counts. */
const steps = [];
/** Does this picture stand the way the frame does? One that was turned a moment ago waits for the frame. */
const suits = b => { const d = now.device; return !d || Math.abs(b.width / b.height - d.width / d.height) < .12; };
/** The film of an iPad that lies on its side comes standing, with its top at the right: it is turned back. */
let turned = null;
function upright(b) {
  const d = now.device; if (!d || !/^iPad/.test(d.name) || d.width < d.height || b.width > b.height) return b;
  const c = turned ??= document.createElement('canvas'), x = c.getContext('2d', { alpha: false }); if (c.width !== b.height || c.height !== b.width) { c.width = b.height; c.height = b.width; }
  x.setTransform(0, -1, 1, 0, 0, b.width); x.drawImage(b, 0, 0); b.close(); return c;
}
function paint(b) {
  const k = devicePixelRatio || 1, w = Math.min(Math.round(parseFloat(phone.style.width) * k) || b.width, b.width), h = Math.min(Math.round(parseFloat(phone.style.height) * k) || b.height, b.height);
  let from = b, fw = b.width, fh = b.height;
  for (let i = 0; fw >= w * 2; i++) { const c = steps[i] ??= document.createElement('canvas'), x = c.getContext('2d', { alpha: false }); fw = Math.round(fw / 2); fh = Math.round(fh / 2); if (c.width !== fw || c.height !== fh) { c.width = fw; c.height = fh; } x.imageSmoothingQuality = 'high'; x.drawImage(from, 0, 0, from.width, from.height, 0, 0, fw, fh); from = c; }
  if (screen.width !== w || screen.height !== h) { screen.width = w; screen.height = h; } ink.imageSmoothingQuality = 'high'; ink.drawImage(from, 0, 0, fw, fh, 0, 0, w, h);
}
/** As big as the room allows, never bigger than life. */
function fit() { const d = now.device; if (!d) return; const s = $('#stage'), k = Math.min((s.clientWidth - 28) / d.width, (s.clientHeight - 30) / d.height, 1); // Whole pixels, and as odd or even as the room, so it is centred on whole ones too: half a pixel blurs every letter.
  const whole = (v, room) => { const n = Math.round(v); return n - Math.abs(Math.round(room) - n) % 2; }, box = [whole(d.width * k, s.clientWidth), whole(d.height * k, s.clientHeight - 14)], old = phone.style.width; phone.style.width = `${box[0]}px`; phone.style.height = `${box[1]}px`; if (old !== phone.style.width) stream?.again?.(); phone.style.setProperty('--round', (d.corners || [Math.min(d.width, d.height) * (d.platform === 'android' ? .06 : d.name.includes('iPad') ? .025 : .125)]).map(r => `${r * k}px`).join(' ')); }
new ResizeObserver(fit).observe($('#stage'));

async function watch(id) {
  if (stream?.id === id) return; stream?.stop.abort(); const me = stream = { id, stop: new AbortController() }; picture = false;
  try {
    const r = (await fetch(at + '/api/stream', { signal: me.stop.signal })).body.getReader(); let held = new Uint8Array(0), drawing = false, next = null, seen = null; me.again = () => { if (seen) draw(seen); };
    const draw = async bytes => { seen = bytes; if (drawing) { next = bytes; return; } drawing = true; try { const b = upright(await createImageBitmap(new Blob([bytes], { type: bytes[0] === 0x89 ? 'image/png' : 'image/jpeg' }))); if (stream === me && !suits(b) && Date.now() - (me.odd ||= Date.now()) < 2500) { clearTimeout(me.later); me.later = setTimeout(() => stream === me && me.again(), 2600); } else if (stream === me) { if (suits(b)) me.odd = 0; paint(b); if (!picture) { picture = true; show(); come(now.device); } } b.close?.(); } catch {} drawing = false; if (next) { const n = next; next = null; draw(n); } };
    for (;;) { const { done, value } = await r.read(); if (done) break; const all = new Uint8Array(held.length + value.length); all.set(held); all.set(value, held.length); held = all;
      for (;;) { if (held.length < 4) break; const n = new DataView(held.buffer, held.byteOffset).getUint32(0); if (held.length < 4 + n) break; draw(held.slice(4, 4 + n)); held = held.slice(4 + n); } }
  } catch {} if (stream === me) { stream = null; setTimeout(() => { if (now.device && !lost) watch(now.device.id); }, 1000); }
}

// The finger: one message after the other; moves that wait are replaced by the newest one.
const queue = []; let sending = false;
const place = e => { const b = screen.getBoundingClientRect(), d = now.device, c = (v, m) => Math.min(Math.max(v, 0), m); return { x: c((e.clientX - b.left) / b.width * d.width, d.width), y: c((e.clientY - b.top) / b.height * d.height, d.height) }; };
async function finger(phase, e) { const v = { phase, ...place(e) }; if (phase === 'move' && queue.at(-1)?.phase === 'move') queue[queue.length - 1] = v; else queue.push(v); if (sending) return; sending = true; while (queue.length) await act('/api/finger', queue.shift()); sending = false; }
let held = false; screen.addEventListener('pointerdown', e => { if (e.button || !now.device) return; held = true; touched = Date.now(); screen.setPointerCapture(e.pointerId); screen.focus(); finger('down', e); });
screen.addEventListener('pointermove', e => { if (held) finger('move', e); }); for (const n of ['pointerup', 'pointercancel']) screen.addEventListener(n, e => { if (held) { held = false; finger('up', e); } });
// A wheel is a swipe: collected for a moment, so one turn is one gesture.
let wheel = null; screen.addEventListener('wheel', e => { e.preventDefault(); if (!now.device) return; if (!wheel) { wheel = { ...place(e), dx: 0, dy: 0 }; setTimeout(() => { const w = wheel, d = now.device; wheel = null; if (!d) return; const c = (v, m) => Math.min(Math.max(v, 8), m - 8), side = Math.abs(w.dx) > Math.abs(w.dy); const to = side ? [c(w.x - w.dx * 1.5, d.width), w.y] : [w.x, c(w.y - w.dy * 1.5, d.height)]; if (Math.hypot(to[0] - w.x, to[1] - w.y) > 6) act('/api/swipe', { from: [w.x, w.y], to, seconds: .18 }); }, 110); } wheel.dx += e.deltaX; wheel.dy += e.deltaY; }, { passive: false });
// The keyboard, while the phone has it. Letters that come quickly go together.
let typed = '', typing = Promise.resolve(); const flush = () => { const x = typed; typed = ''; if (x) typing = typing.then(() => act('/api/type', { text: x })); };
const KEYS = { Enter: 'enter', Backspace: 'backspace', Tab: 'tab', Escape: 'escape', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
screen.addEventListener('keydown', e => { if (e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph'))) return; /* Windows says Ctrl for AltGr too, which writes @ and € */ const k = KEYS[e.key]; if (k) { e.preventDefault(); clearTimeout(flush.timer); flush(); typing = typing.then(() => act('/api/key', { key: k })); } else if ([...e.key].length === 1) { e.preventDefault(); typed += e.key; clearTimeout(flush.timer); flush.timer = setTimeout(flush, 180); } });
screen.addEventListener('paste', e => { e.preventDefault(); typed += e.clipboardData.getData('text'); flush(); });

function shut() { menu.hidden = true; for (const b of document.querySelectorAll('[aria-haspopup]')) b.ariaExpanded = 'false'; }
function open(from, rows) {
  menu.replaceChildren(...rows.map(r => { if (!r) return document.createElement('hr'); if (typeof r === 'string') { const p = document.createElement('p'); p.textContent = r; return p; } const b = document.createElement('button'); b.role = 'menuitem'; b.append(r.name); if (r.note) { const s = document.createElement('small'); s.textContent = r.note; b.append(s); } b.onclick = () => { shut(); r.go(); }; return b; }));
  menu.hidden = false; from.ariaExpanded = 'true'; menu.style.left = `${Math.max(10, Math.min(from.getBoundingClientRect().left, innerWidth - menu.offsetWidth - 10))}px`; menu.querySelector('button')?.focus({ focusVisible: false });
}
addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('[aria-haspopup]')) shut(); }); addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
const toggled = b => { const was = b.ariaExpanded === 'true'; shut(); return was; };
$('#device').onclick = e => { const b = e.currentTarget; if (toggled(b)) return; const row = d => ({ name: d.name, note: d.id === now.device?.id ? '●' : d.project && root(d.project) !== root(project) ? d.project : d.booted ? t('on') : d.os, go: () => choose(d) }), kinds = [now.devices.filter(d => d.platform !== 'android'), now.devices.filter(d => d.platform === 'android')].filter(l => l.length);
  open(b, [...kinds.flatMap((l, i) => [...i ? [null] : [], ...l.map(row)]), ...now.device ? [null, { name: t('Turn off'), go: () => act('/api/shutdown') }] : []]); };
$('#start').onclick = async () => { if (now.setup && !now.devices.length) { try { await post('/api/setup', { accept: true }); } catch (e) { return say(e.message); } } act('/api/boot'); };
const DO = { back: () => act('/api/button', { button: 'back' }), home: () => act('/api/button', { button: 'home' }), lock: () => act('/api/button', { button: 'lock' }), mode: () => act('/api/look-mode', { mode: 'toggle' }), apps: async b => { if (toggled(b)) return; try { const { apps } = await (await fetch(at + '/api/apps')).json(), row = a => ({ name: a.name, go: () => act('/api/launch', { app: a.id }) }), own = apps.filter(a => a.own); open(b, [...own.map(row), ...own.length ? [null] : [], ...apps.filter(a => !a.own).map(row)]); } catch (e) { say(e.message); } } };
for (const b of document.querySelectorAll('[data-do]')) b.onclick = () => DO[b.dataset.do](b);

function listen() {
const es = events = new EventSource(at + '/api/events'); es.addEventListener('page', e => { if (edition && edition !== e.data) location.reload(); edition = e.data; });
es.addEventListener('shape', e => { const d = JSON.parse(e.data); if (now?.device?.id !== d.id) return; now.device = d; fit(); stream?.again?.(); });
es.addEventListener('state', e => { lost = false; now = JSON.parse(e.data); show(); }); es.onerror = () => { if (es !== events) return; lost = true; stream?.stop.abort(); show(); };
// The work went on at the other phone of this project. The page follows, unless a hand is on this one or both are at work.
es.addEventListener('elsewhere', e => { const t = Date.now(), d = JSON.parse(e.data); if (d.now && !now?.device && !held && t - touched > 8000) return go(d.project); if (!held && t - touched > 8000 && t - own > 3000 && t - came > 5000) go(d.project); });
es.addEventListener('did', e => { own = Date.now(); const { step, at } = JSON.parse(e.data); shown(step).then(([a, text, more, ms]) => { lamp.do(a, more, ms); words(text); }); if (at && now.device) for (const [x, y] of [[at.x, at.y], ...at.to ? [at.to] : []]) { const m = document.createElement('b'); m.style.left = `${x / now.device.width * 100}%`; m.style.top = `${y / now.device.height * 100}%`; m.onanimationend = () => m.remove(); $('#marks').append(m); } });
}
go(project);
