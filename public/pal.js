// The little lantern under the phone shows what the agent does. One body, moved by springs: whatever comes next starts from where it is,
// so nothing jumps from one picture to another. With nothing to do it passes the time: small acts, one leading into the next.
// It stands on a line H below its own top; around that the canvas goes on, over the phone and the buttons, so nothing it throws or shines is cut.
const H = 66, ABOVE = 110, BELOW = 80, INK = '#17130f', PAPER = '#f4ead6', RED = '#e2553b', DEEP = '#b83c28', GOLD = '#f3b83e', NIGHT = '#27324a', TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const PROPS = ['glass', 'camera', 'keys', 'box', 'tile', 'button', 'moon', 'chain', 'parcel', 'ring', 'drop', 'fly', 'glow', 'balls', 'cup', 'notes', 'zzz', 'plane'];
const REST = { up: 0, lean: 0, x: 0, lookX: 0, lookY: .2, left: 0, right: 0, wide: 1, lx: -21, ly: -10, rx: 21, ry: -10, smile: .4, lid: 0, turn: 0, tileY: 0, ...Object.fromEntries(PROPS.map(p => [p, 0])) };
const AWAKE = { ...REST, up: 1, left: 1, right: 1, lookY: 0, smile: .6 };
const wave = (t, every, from = 0) => Math.sin((t / every + from) * TAU), beat = (t, every) => { const p = (t % every) / every; return p < .22 ? Math.sin(p / .22 * Math.PI) : 0; };
/** What each doing looks like at `t` seconds after it began. */
const DO = {
  look: t => { const s = Math.sin(t * 1.9), k = Math.sign(s) * Math.min(1, Math.abs(s) * 1.7); return { glass: 1, lookX: k, lookY: -.55, lean: k * .07, rx: 13 + k * 3, ry: -20, wide: 1.12, lx: -20, ly: -8, smile: .2 }; },
  film: t => ({ camera: 1, turn: t * 5, left: .12, right: 1.1, lookX: .7, lookY: -.1, x: -16, rx: 21, ry: -20, lx: -18, ly: -9 + wave(t, .5) * .8, lean: .05 + wave(t, 3) * .03, smile: .9 }),
  tap: t => { const b = beat(t, .85); return { rx: 27 + b * 3, ry: -40 - b * 9, lookX: .75, lookY: -.9, lean: .09 + b * .05, ring: b > .55 ? 1 : 0, wide: 1.06, smile: .8 }; },
  swipe: (t, way) => { const p = (t % 1.1) / 1.1, k = p < .55 ? 1 - (1 - p / .55) ** 3 : 1 - (p - .55) / .45, [dx, dy] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[way] || [.7, -.7]; return { rx: 27 + dx * (k * 26 - 10), ry: -30 + dy * (k * 24 - 12), lookX: .55 + dx * (k - .5), lookY: -.4 + dy * (k - .5), lean: dx * (k - .5) * .16 }; },
  type: t => ({ keys: 1, lx: -9 + wave(t, .9) * 4, rx: 9 + wave(t, .7) * 4, ly: -9 - Math.max(0, wave(t, .26)) * 6, ry: -9 - Math.max(0, wave(t, .26, .5)) * 6, lookX: wave(t, 1.1) * .45, lookY: .85, lean: wave(t, 1.1) * .03, smile: .5 }),
  open: t => { const o = Math.min(1, Math.max(0, (t - .35) / .25)); return { x: -34, box: 1, lid: o, tile: o, tileY: o * (22 + wave(t, 1.6) * 2), lookX: .9, lookY: -.2 - o * .5, wide: 1 + o * .22, smile: .4 + o * .6, rx: 21 + o * 2, ry: -14 - o * 14, ly: -10 - o * 16, lean: .05 }; },
  close: t => { const o = Math.min(1, Math.max(0, (t - .3) / .35)); return { x: -34, box: 1, lid: 1 - Math.max(0, o * 1.6 - .6), tile: 1 - o, tileY: 22 * (1 - o), lookX: .9, lookY: .3 * o, rx: 24, ry: -30 + o * 14, smile: .4 }; },
  press: t => { const b = beat(t, .8); return { x: -24, button: 1 - b * .001, tileY: b, rx: 26 + b * 3, ry: -26 + b * 11, lookX: .85, lookY: .4, lean: .06 + b * .05 }; },
  mode: t => ({ x: -26, moon: 1, turn: Math.min(1, t / 1.1) * Math.PI, lookX: .9, lookY: -.5, rx: 21, ry: -24, wide: 1.1, smile: .8 }),
  link: t => ({ x: -34, chain: 1, turn: Math.min(1, Math.max(0, (t - .2) / .5)), lookX: .9, lookY: -.1, rx: 24, ry: -20, smile: .7 }),
  install: t => ({ parcel: 1, up: 1 + wave(t, .9) * .02, lx: -14, rx: 14, ly: -14 + wave(t, .9), ry: -14 + wave(t, .9), lookY: .7, lean: wave(t, 1.8) * .06, smile: .5 }),
  oops: t => ({ drop: 1, lookX: wave(t, 1.4) * .6, lookY: .1, wide: 1.2, smile: -.6, lx: -14, rx: 14, ly: -30, ry: -30, lean: wave(t, .5) * .02 }),
};
const hop = (t, every) => Math.abs(Math.sin(t / every * Math.PI)), ease = p => { p = Math.max(0, Math.min(1, p)); return p * p * (3 - 2 * p); }, mix = (a, b, p) => a + (b - a) * ease(p);
/** What it does with its free time: how long, how it looks after `t` seconds, and what may follow. Without `next` anything may. */
const IDLE = {
  around: { long: 3.4, at: t => ({ lookX: t < 1.1 ? -.9 : t < 2.2 ? .9 : 0, lookY: t < 2.2 ? -.1 : -.8, lean: t < 1.1 ? -.05 : t < 2.2 ? .05 : 0, smile: .5 }) },
  wave: { long: 2.6, at: t => ({ rx: 27 + wave(t, .42) * 5, ry: -42, lean: .06 + wave(t, .84) * .03, lookY: -.3, smile: 1, wide: 1.08 }) },
  stroll: { long: 5.2, at: t => { const x = t < 1.7 ? mix(0, 72, t / 1.7) : t < 4.2 ? mix(72, -72, (t - 1.9) / 2.3) : mix(-72, 0, (t - 4.3) / .8), right = t < 1.8 || t > 4.25, rest = t > 1.7 && t < 1.95 || t > 4.2 && t < 4.35; return { x, up: 1 + (rest ? 0 : hop(t, .36) * .12), lean: rest ? 0 : right ? .1 : -.1, lookX: right ? .8 : -.8, lx: -21 + wave(t, .72) * 3, rx: 21 + wave(t, .72) * 3, ly: -13, ry: -13, smile: .8 }; } },
  firefly: { long: 5, next: ['glow'], flies: t => [Math.sin(t * 1.5) * 62, -38 + Math.sin(t * 3.1) * 13], at: t => { const [fx, fy] = IDLE.firefly.flies(t), near = t > 3.6, grab = near ? beat(t - 3.6, .7) : 0; return { fly: 1, x: near ? fx * .55 : fx * .2, lookX: Math.max(-1, Math.min(1, fx / 34)), lookY: -.5, lean: fx / 62 * .1, up: 1 + grab * .14, wide: 1.12, smile: near ? .9 : .5, ...near ? { lx: -17, rx: 17, ly: -34 - grab * 10, ry: -34 - grab * 10 } : {} }; } },
  // Caught: it shines from inside, until it is let go again.
  glow: { long: 3.6, next: ['wave', 'dance', 'around'], at: t => ({ glow: t < 2.8 ? 1 : 0, lx: -13, rx: 13, ly: -14, ry: -14, lookY: t < 2.8 ? .8 : -.9, smile: 1, wide: 1.1, up: 1 + wave(t, 1.6) * .015, lean: wave(t, 3.2) * .04 }) },
  juggle: { long: 5.4, at: t => ({ balls: t < 4.8 ? 1 : 0, lx: -23 + wave(t, .6) * 2, rx: 23 - wave(t, .6) * 2, ly: -15 - wave(t, .6) * 3, ry: -15 + wave(t, .6) * 3, lookX: wave(t, 1.2) * .5, lookY: -.75, lean: wave(t, 1.2) * .03, smile: .7 }) },
  coffee: { long: 5.6, next: ['whistle', 'stroll', 'around', 'juggle'], at: t => { const sip = t % 2.8 > 1 && t % 2.8 < 2.2 ? 1 : 0; return { cup: 1, rx: sip ? 9 : 19, ry: sip ? -17 : -15, left: sip ? 0 : 1, right: sip ? 0 : 1, lean: sip ? -.05 : .02, lookX: sip ? 0 : .5, lookY: sip ? 0 : .5, smile: sip ? .3 : 1 }; } },
  whistle: { long: 3.6, next: ['dance', 'stroll'], at: t => ({ notes: 1, lookX: -.6, lookY: -.6, smile: -.1, lean: wave(t, 1.2) * .06, lx: -14, rx: 14, ly: -8, ry: -8 }) },
  dance: { long: 4.8, at: t => { const side = wave(t, .96), k = Math.sign(side) * Math.min(1, Math.abs(side) * 2); return { notes: 1, x: k * 13, lean: k * .13, up: 1 + hop(t, .48) * .07, lx: -23, rx: 23, ly: k > 0 ? -38 : -14, ry: k > 0 ? -14 : -38, left: t % 3.84 > 2.9 ? 0 : 1, right: t % 3.84 > 2.9 ? 0 : 1, smile: 1 }; } },
  plane: { long: 4.6, flies: t => t < .7 ? [28, -34 + ease(t / .7) * 3] : t < 1.9 ? [28 + (t - .7) * 92, -31 - Math.sin((t - .7) * 2.4) * 16] : [-150 + (t - 1.9) * 78, -46 + ease((t - 1.9) / 1.7) * 22], at: t => { const hit = t > 3.55, away = t > 1.9; return { plane: hit ? 0 : 1, rx: t < .5 ? 22 : t < 1 ? 31 : 21, ry: t < .5 ? -32 : t < 1 ? -36 : -10, lookX: hit ? wave(t, .7) * .5 : !away ? .9 : t < 2.5 ? .9 : -.9, lookY: hit ? -.2 : -.5, lean: t < .5 ? -.08 : t < 1 ? .1 : hit ? .13 * Math.max(0, 1 - (t - 3.55) * 1.6) : 0, wide: hit ? 1.25 : 1, smile: hit ? -.2 : .8 }; } },
  yawn: { long: 2.4, next: ['nap'], at: t => { const k = t > .3 && t < 1.8; return { up: k ? 1.06 : 1, lx: k ? -25 : -21, rx: k ? 25 : 21, ly: k ? -44 : -10, ry: k ? -44 : -10, left: k ? 0 : .6, right: k ? 0 : .6, smile: k ? 1.5 : .2, lean: wave(t, 2.4) * .04 }; } },
  nap: { long: 5.2, next: ['startle'], at: t => ({ left: t < .9 ? .45 : 0, right: t < 1.3 ? .4 : 0, zzz: t > 1.2 ? 1 : 0, lean: .1 + wave(t, 3) * .025, up: 1 - .03 + wave(t, 3) * .025, lookY: .7, smile: .2, lx: -13, rx: 13, ly: -8, ry: -8 }) },
  startle: { long: 1.5, next: ['around', 'coffee'], at: t => ({ up: t < .22 ? 1.16 : 1, wide: 1.28, smile: t < .9 ? -.5 : .4, lx: -25, rx: 25, ly: t < .7 ? -34 : -10, ry: t < .7 ? -34 : -10, lookX: t < .7 ? 0 : wave(t, .8) * .8 }) },
};
const FAST = new Set(['lx', 'ly', 'rx', 'ry', 'turn', 'lid', 'tileY', 'ring']);
/** What comes after `was`; not one of the acts just seen, unless the story asks for it. */
export function follows(was, seen, roll = Math.random()) { const l = IDLE[was]?.next || Object.keys(IDLE).filter(k => !['glow', 'nap', 'startle'].includes(k)), fresh = l.filter(k => !seen.includes(k)), from = fresh.length ? fresh : l; return from[Math.floor(roll * from.length) % from.length]; }
export const acts = IDLE;

export function pal(canvas) {
  const c = canvas.getContext('2d'), now = { ...REST }, speed = Object.fromEntries(Object.keys(REST).map(k => [k, 0])); let what = null, arg, since = 0, last = 0, asked = 0, blinkAt = 0, sleep = 0, ringAt = 9, act = 'wave', actAt = 0, seen = [], fly = [0, -40];
  const dpr = Math.max(2, devicePixelRatio || 1); let W = 0;
  const fit = () => { const w = Math.max(240, document.documentElement.clientWidth); if (w === W) return; W = w; canvas.width = W * dpr; canvas.height = (ABOVE + H + BELOW) * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${ABOVE + H + BELOW}px`; canvas.style.top = `${-ABOVE}px`; c.lineCap = c.lineJoin = 'round'; };
  fit(); addEventListener('resize', () => { fit(); ask(); });
  const path = (f, fill, line, wide = 1.6) => { c.beginPath(); f(); if (fill) { c.fillStyle = fill; c.fill(); } if (line) { c.strokeStyle = line; c.lineWidth = wide; c.stroke(); } };
  const at = (x, y, s, turn, f) => { if (s < .02) return; c.save(); c.translate(x, y); c.rotate(turn); c.scale(s, s); f(); c.restore(); }, dot = (x, y, r) => c.arc(x, y, r, 0, TAU);

  function eye(x, open, blink, k) {
    const r = 6.4 * now.wide * k, o = Math.max(0, Math.min(1.1, open)) * (1 - blink); c.save(); c.translate(x, -28);
    // The lid is a curve that comes down over the eye; closed it is a smile.
    if (o > .1) { c.save(); path(() => c.ellipse(0, 0, r, Math.max(.6, r * Math.min(1, o)), 0, 0, TAU), PAPER, INK, 1.5); c.clip(); const px = now.lookX * r * .42, py = now.lookY * r * .4; path(() => dot(px, py, r * .52), INK); path(() => dot(px - r * .18, py - r * .2, r * .17), '#fff'); c.restore(); }
    else path(() => { c.moveTo(-r * .8, 0); c.quadraticCurveTo(0, r * .7, r * .8, 0); }, null, INK, 1.8); c.restore();
  }
  // Its light is the page's, not the canvas's: it falls on the phone and on the buttons too.
  const light = document.getElementById('light');
  const shine = (x, k) => { if (!light) return; k = Math.max(0, Math.min(1, k)); light.style.opacity = k < .02 ? 0 : k; if (k >= .02) light.style.transform = `translate(${x}px, ${canvas.getBoundingClientRect().top + ABOVE + H - 28}px)`; };
  const hand = (x, y) => path(() => dot(x, y, 4.6), PAPER, INK, 1.5);

  function draw(t) {
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, ABOVE + H + BELOW); c.save(); c.translate(W / 2, ABOVE + H - 2);
    const gap = 3.4, b = (t - blinkAt) / .16, blink = b > 0 && b < 1 ? Math.sin(b * Math.PI) : 0; if (b > 1) blinkAt = t + gap * (.5 + Math.random()); const drop = (1 - now.up) * 48, squash = Math.max(-.14, Math.min(.14, speed.up * .035)), breath = wave(t, 2.4) * .012, x = now.x;
    // Things that stand beside it.
    at(34, 0, now.box, 0, () => { at(0, -12 - now.tileY, now.tile, 0, () => { path(() => c.roundRect(-9, -9, 18, 18, 5), GOLD, INK); path(() => { c.moveTo(-3.5, 0); c.lineTo(-.5, 3); c.lineTo(4, -3); }, null, INK, 2); }); path(() => c.roundRect(-14, -17, 28, 17, 2.5), '#c9935a', INK); path(() => { c.moveTo(-14, -11); c.lineTo(14, -11); }, null, '#a87542', 1.4); for (const s of [-1, 1]) { c.save(); c.translate(14 * s, -17); c.rotate(s * now.lid * 2.2); path(() => c.roundRect(s > 0 ? -14 : 0, -3, 14, 4, 1.5), '#dba96d', INK, 1.4); c.restore(); } });
    at(22, 0, now.button, 0, () => { path(() => c.roundRect(-13, -6, 26, 6, 2), '#5a5a61', INK); path(() => { c.ellipse(0, -7 + now.tileY * 2.5, 9, 6, 0, Math.PI, 0); c.closePath(); }, GOLD, INK); });
    at(30, -30, now.moon, now.turn, () => { path(() => dot(0, 0, 12), GOLD, INK); path(() => c.arc(0, 0, 12, -Math.PI / 2, Math.PI / 2), NIGHT, INK); for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + (i + .5) * Math.PI / 5; path(() => { c.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); c.lineTo(Math.cos(a) * 18, Math.sin(a) * 18); }, null, GOLD, 2); } path(() => dot(6, -3, 1.2), PAPER); path(() => dot(4, 4, .9), PAPER); });
    at(26, -20, now.chain, -.35, () => { const d = 15 - now.turn * 9; for (const s of [-1, 1]) { path(() => c.roundRect(s * d - 10, -5, 20, 10, 5), null, INK, 6); path(() => c.roundRect(s * d - 10, -5, 20, 10, 5), null, s < 0 ? PAPER : GOLD, 3); } });
    c.restore(); c.save(); shine(W / 2 + x, now.glow * (.85 + wave(t, .9) * .15)); c.beginPath(); c.rect(0, 0, W, ABOVE + H); c.clip(); c.translate(W / 2, ABOVE + H - 2);
    // The lantern itself: it stretches when it rises and gives when it lands.
    c.save(); c.translate(x, drop); c.rotate(now.lean); c.scale(1 - squash - breath, 1 + squash + breath);
    path(() => { c.moveTo(0, -48); c.quadraticCurveTo(-4, -55, 1, -56); }, null, INK, 1.6); path(() => c.roundRect(-10, -49, 20, 5, 2), '#3a322b', INK, 1.4); path(() => c.roundRect(-9, -5, 18, 5, 2), '#3a322b', INK, 1.4);
    const body = () => { c.moveTo(-10, -44); c.bezierCurveTo(-27, -42, -27, -7, -10, -5); c.lineTo(10, -5); c.bezierCurveTo(27, -7, 27, -42, 10, -44); c.closePath(); }; path(body, RED); c.save(); c.beginPath(); body(); c.clip(); for (const [y, k] of [[-37, 3], [-28, 5], [-19, 5], [-11, 3]]) path(() => { c.moveTo(-24, y); c.quadraticCurveTo(0, y + k, 24, y); }, null, DEEP, 1.1); if (now.glow > .02) { const g = c.createRadialGradient(0, -22, 2, 0, -22, 26); g.addColorStop(0, `rgb(255 226 130 / ${.85 * Math.min(1, now.glow) * (.85 + wave(t, .9) * .15)})`); g.addColorStop(1, 'rgb(255 200 80 / 0)'); c.fillStyle = g; c.fillRect(-28, -50, 56, 50); } c.restore(); path(body, null, INK, 1.7);
    // Through the glass one eye is bigger.
    eye(-7.6, now.left, blink, 1); eye(7.6, now.right, blink, 1 + now.glass * .16); path(() => { c.moveTo(-3.6, -16 - Math.min(0, now.smile) * 2); c.quadraticCurveTo(0, -16 + now.smile * 5, 3.6, -16 - Math.min(0, now.smile) * 2); }, null, INK, 1.7);
    at(15, -46, now.drop, .2, () => path(() => { c.moveTo(0, -5); c.quadraticCurveTo(5, 1, 0, 4); c.quadraticCurveTo(-5, 1, 0, -5); }, '#8ec9ee', INK, 1.3)); c.restore();
    // Things it holds go with the hands.
    const lx = x + now.lx, rx = x + now.rx, ly = now.ly + drop, ry = now.ry + drop;
    at(x, 0, now.keys, 0, () => { path(() => c.roundRect(-24, -9, 48, 10, 3), '#d9d2c4', INK); for (let i = 0; i < 7; i++) { const near = Math.min(Math.abs(-18 + i * 6 - now.lx) + Math.max(0, -9 - now.ly) * 3, Math.abs(-18 + i * 6 - now.rx) + Math.max(0, -9 - now.ry) * 3); path(() => c.roundRect(-20.4 + i * 6, -6 + (near < 5 ? 1.4 : 0), 4.8, 4, 1), near < 5 ? GOLD : '#8d867a'); } });
    at(x, -9 + drop, now.parcel, 0, () => { path(() => c.roundRect(-13, -9, 26, 18, 2.5), '#c9935a', INK); path(() => { c.moveTo(0, -9); c.lineTo(0, 9); c.moveTo(-13, 0); c.lineTo(13, 0); }, null, PAPER, 2); });
    at(rx + 9, ry - 1, now.camera, 0, () => { path(() => c.roundRect(-8, -7, 20, 14, 3), '#3b3b42', INK); path(() => { c.moveTo(12, -3); c.lineTo(19, -6); c.lineTo(19, 6); c.lineTo(12, 3); }, '#5a5a61', INK, 1.4); for (const [cx, r] of [[-3, 6], [8, 5]]) { path(() => dot(cx, -12, r), '#5a5a61', INK, 1.4); for (let i = 0; i < 3; i++) { const a = now.turn + i * TAU / 3; path(() => dot(cx + Math.cos(a) * r * .5, -12 + Math.sin(a) * r * .5, r * .2), INK); } } path(() => dot(-4, -3, 1.3), wave(t, 1) > 0 ? '#ff5a4d' : '#7a2a24'); });
    ringAt = now.ring > .5 && ringAt > .45 ? 0 : ringAt; if (ringAt < .5) { const k = ringAt / .5; c.globalAlpha = 1 - k; path(() => dot(rx, ry - 5, 4 + k * 11), null, GOLD, 2.4 * (1 - k) + .4); c.globalAlpha = 1; }
    if (now.up > .5) { hand(lx, ly); at(rx, ry, now.glass, now.lean - .6, () => { path(() => { c.moveTo(0, 0); c.lineTo(0, 9); }, null, INK, 5.4); path(() => { c.moveTo(0, 0); c.lineTo(0, 9); }, null, '#c9935a', 2.8); path(() => dot(0, -8, 9.4), 'rgb(190 225 245 / .28)', INK, 4.2); path(() => dot(0, -8, 9.4), null, GOLD, 1.9); path(() => c.arc(0, -8, 6.2, 3.5, 4.4), null, '#fff', 1.5); }); hand(rx + now.glass * 5, ry + now.glass * 7); }
    // What it plays with.
    if (now.balls > .02) for (let i = 0; i < 3; i++) { const p = (t / 1.2 + i / 3) % 1, there = p < .5, q = there ? p * 2 : p * 2 - 1, bx = there ? -23 + q * 46 : 23 - q * 46; at(x + bx, -17 - 4 * q * (1 - q) * (there ? 40 : 26), now.balls, 0, () => path(() => dot(0, 0, 4.4), [GOLD, '#7fb7a0', PAPER][i], INK, 1.4)); }
    at(rx + 4, ry - 2, now.cup, now.lean * 2 - (now.rx < 14 ? .5 : 0), () => { path(() => c.arc(6.5, 0, 3.4, -1.3, 1.6), null, INK, 3.6); path(() => c.arc(6.5, 0, 3.4, -1.3, 1.6), null, PAPER, 1.4); path(() => { c.moveTo(-6, -5); c.lineTo(6, -5); c.lineTo(5, 5); c.quadraticCurveTo(0, 7, -5, 5); c.closePath(); }, PAPER, INK, 1.5); for (const s of [-2.4, 2.4]) { c.globalAlpha = .55; path(() => { const w = wave(t, 1.3, s) * 1.6; c.moveTo(s, -8); c.quadraticCurveTo(s + w, -11, s, -14); c.quadraticCurveTo(s - w, -17, s, -19); }, null, PAPER, 1.3); c.globalAlpha = 1; } });
    const drift = (n, every, f) => { for (let i = 0; i < n; i++) { const p = (t / every + i / n) % 1; c.globalAlpha = Math.sin(p * Math.PI); f(p, i); c.globalAlpha = 1; } };
    if (now.notes > .02) drift(3, 2.1, (p, i) => at(x + (i % 2 ? 1 : -1) * (30 + p * 15), -26 - p * 26, now.notes, wave(t, 1.4, i / 3) * .25, () => { path(() => c.ellipse(-2, 4, 3, 2.3, -.4, 0, TAU), GOLD); path(() => { c.moveTo(.8, 3.6); c.lineTo(.8, -5); c.quadraticCurveTo(5, -4, 4.6, 0); }, null, GOLD, 1.6); }));
    if (now.zzz > .02) drift(3, 2.7, (p, i) => at(x + 21 + p * 20, -40 - p * 16, now.zzz * (.5 + p * .6), .12, () => path(() => { c.moveTo(-4, -4); c.lineTo(4, -4); c.lineTo(-4, 4); c.lineTo(4, 4); }, null, PAPER, 2)));
    at(fly[0], fly[1], now.fly, 0, () => { const g = c.createRadialGradient(0, 0, 1, 0, 0, 13); g.addColorStop(0, `rgb(255 226 130 / ${.75 + wave(t, .5) * .2})`); g.addColorStop(1, 'rgb(255 210 110 / 0)'); c.fillStyle = g; c.fillRect(-13, -13, 26, 26); for (const s of [-1, 1]) path(() => c.ellipse(s * 2.6, -2.6, 3, 1.5 + Math.abs(wave(t, .09)), s * .6, 0, TAU), 'rgb(244 234 214 / .7)'); path(() => dot(0, 0, 2.1), '#ffe48a', INK, .9); });
    at(fly[0], fly[1], now.plane, fly[2] || 0, () => { path(() => { c.moveTo(13, 0); c.lineTo(-10, -7); c.lineTo(-5, 0); c.closePath(); }, PAPER, INK, 1.3); path(() => { c.moveTo(13, 0); c.lineTo(-5, 0); c.lineTo(-8, 6); c.closePath(); }, '#d6cbb4', INK, 1.3); });
    c.restore();
  }
  // A new act takes over where the last one left everything.
  function begin(name, t) { seen = [...seen, name].slice(-5); act = name; actAt = t; }
  function frame(ms) {
    const t = ms / 1000, dt = Math.min(.034, last ? t - last : .016); last = t; asked = 0; ringAt += dt; if (!actAt) begin(act, t);
    if (!what && !still.matches && t - actAt > IDLE[act].long) begin(follows(act, seen), t);
    const free = still.matches ? null : IDLE[act], goal = what ? { ...AWAKE, ...DO[what](t - since, arg) } : { ...AWAKE, ...free?.at(t - actAt) };
    if (!what && free?.flies) { const [fx, fy] = free.flies(t - actAt), [ax, ay] = free.flies(t - actAt + .03); fly = [fx, fy, Math.atan2(ay - fy, ax - fx)]; }
    for (const k of Object.keys(REST)) { if (still.matches) { now[k] = goal[k]; continue; } const [s, d] = FAST.has(k) ? [420, 34] : k === 'up' ? [190, 17] : [230, 23]; for (let i = 0; i < 2; i++) { speed[k] += ((goal[k] - now[k]) * s - speed[k] * d) * dt / 2; now[k] += speed[k] * dt / 2; } }
    draw(t); if (!still.matches || what) ask(); else last = 0;
  }
  const ask = () => { asked ||= requestAnimationFrame(frame); };
  document.fonts?.ready.then(ask); ask();
  /** It does this now, for a while, then it has time for itself again. */
  return { play(name) { begin(name, performance.now() / 1000); ask(); }, do(name, more, ms = 3600) { const t = performance.now() / 1000; if (what !== name || arg !== more || t - since > 2.6) { if (what === 'mode' || what === 'film') { now.turn %= TAU; } since = t; } what = name; arg = more; blinkAt ||= t + 1.5; clearTimeout(sleep); sleep = setTimeout(() => { what = null; begin(follows('', seen), performance.now() / 1000); ask(); }, ms); ask(); } };
}
