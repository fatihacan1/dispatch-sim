// Every project has a phone of its own, so two of them can work at the same time. A room is a project: its phone, what was done last there, and who watches.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Ios, devices as iosDevices } from './ios.js'; import { Android, another, devices as androidDevices } from './android.js'; import { fail } from './phone.js'; import { install, missing, setup } from './setup.js';

const KEPT = process.env.SIM_STATE || path.join(os.homedir(), '.dispatch', 'simulator-rooms.json');
const read = () => { try { const v = JSON.parse(fs.readFileSync(KEPT, 'utf8')); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
export const companion = () => new Ios().companion || new Android().companion;
/** The three pieces of Android, on Windows. Every page sees how far it is. */
export const prepare = async () => { await install(() => { for (const r of rooms.values()) r.news(); }); for (const r of rooms.values()) r.news(); };
export const devices = async () => (await Promise.all([iosDevices().catch(() => []), androidDevices().catch(() => [])])).flat().sort((a, b) => b.booted - a.booted);

/** Which phone a room gets when it did not name one: its own from last time, else a free one; one that is on already before one that has to start. */
export function choose(all, { platform, own, taken }) {
  const l = platform ? all.filter(d => d.platform === platform) : all, mine = l.find(d => d.id === own); if (mine) return mine;
  const free = l.filter(d => !taken.has(d.id)); return free.find(d => d.booted) || free.find(d => /iPhone|Android|Pixel/i.test(d.name)) || free[0] || null;
}

const phones = new Map(), rooms = new Map(); let kept = null;
/** One connection to a device, however many rooms look at it. */
const phoneOf = d => { let p = phones.get(d.id); if (!p) { phones.set(d.id, p = d.platform === 'android' ? new Android() : new Ios()); p.setMaxListeners(0); for (const e of ['starting', 'change']) p.on(e, () => { for (const r of rooms.values()) if (r.phone === p) r.heard(e); }); } return p; };

export class Room {
  phone = null; wanted = null; last = null; starting = null; watching = new Set(); #job = Promise.resolve();
  constructor(name) { this.name = name; }
  get now() { return this.phone?.now || null; }
  tell(event, data) { for (const r of this.watching) r.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
  async state() {
    const all = await devices(), by = new Map([...rooms.values()].filter(r => r !== this && r.now).map(r => [r.now.id, r.name]));
    return { ok: true, project: this.name, companion: companion(), system: process.platform, setup: setup(), device: this.now, starting: this.starting, devices: all.map(d => ({ ...d, ...by.has(d.id) && { project: by.get(d.id) || '' } })) };
  }
  async news() { this.tell('state', await this.state()); }
  // The new shape goes out at once: the list of all phones takes a second or more to read, and until then an upright picture was pressed into a lying frame.
  heard(event) { if (event === 'change') { this.starting = null; if (this.now) this.tell('shape', this.now); } this.news(); }
  /** What an agent did last: Dispatch offers the live view while it is fresh, and the page shows where it touched. */
  did = (step, at) => { this.last = { step, time: Date.now() }; this.tell('did', { step, at }); for (const r of family(this.name)) if (r !== this) r.tell('elsewhere', { project: this.name, step }); };
  live() { return this.now && this.last && Date.now() - this.last.time < 900_000 ? { id: this.now.id, title: this.now.name, step: this.last.step, quiet: true, time: this.last.time } : null; }

  /** Someone looks: after a restart of this tool the phone of the room is there again, if it is still on. None is started by looking. */
  async wake() { if (this.phone) return; kept ??= read(); const id = kept[this.name]?.[kept[this.name].last]; if (id && (await devices()).some(d => d.id === id && d.booted) && !this.phone) await this.boot({ device: id }).catch(() => {}); }

  /** The phone of this room, started when it is off. One at a time: asked twice, it is started once. */
  boot(b = {}) { const job = this.#job.then(() => this.#boot(b)); this.#job = job.catch(() => {}); return job; }
  async #boot(b) {
    if (this.now && !b.device && (!b.platform || this.now.platform === b.platform)) { await this.phone.pose?.(); if (this.now) return this.now; }
    kept ??= read(); const all = await devices(), taken = new Set([...rooms.values()].filter(r => r !== this).map(r => r.wanted).filter(Boolean)); let d;
    if (b.device) { d = all.find(x => x.id === b.device) || all.find(x => x.name === b.device && !taken.has(x.id)) || all.find(x => x.name === b.device); if (!d) throw fail(`No such phone: ${b.device}`, 404); }
    else {
      const mine = kept[this.name] || {}; d = choose(all, { platform: b.platform, own: mine[b.platform || mine.last], taken });
      // Every Android phone is in use by another project: one more is made. An iPhone would have to be added in Xcode.
      if (!d && b.platform !== 'ios') d = another(all); if (!d) d = choose(all, { platform: b.platform, taken: new Set() });
      if (!d) throw fail(process.platform === 'win32' ? missing().length ? 'Android is not installed yet. The user can press Install in the Simulator, or with their OK: POST /api/setup {"accept":true}.' : 'No phone is installed. Read GET /help, ANDROID.' : 'No phone is installed. For iOS: Xcode, Settings, Components. For Android: GET /help, ANDROID.', 503);
    }
    const next = phoneOf(d), old = this.phone; this.wanted = d.id;
    if (next !== old) { this.starting = { name: d.name, platform: d.platform }; this.phone = next; if (old) this.#leave(old); this.news(); }
    try { const now = await next.use(d.id); this.starting = null; this.#keep(now); this.news(); return now; } catch (e) { this.starting = null; this.wanted = null; this.news(); throw e; }
  }
  #keep(d) { const v = { ...kept[this.name], [d.platform]: d.id, last: d.platform }; if (JSON.stringify(v) === JSON.stringify(kept[this.name])) return; kept[this.name] = v; try { fs.mkdirSync(path.dirname(KEPT), { recursive: true }); fs.writeFileSync(KEPT, JSON.stringify(kept, null, 1)); } catch {} }
  /** Let go, and it stays on. Another room may still look at it. */
  #leave(p) { if (![...rooms.values()].some(r => r.phone === p)) p.release(); }
  async off() { const p = this.phone; if (p?.now) await p.off(); this.wanted = null; }
}
/** The rooms of one project: PROJECT and its other phones, like PROJECT-android or PROJECT-duo. Whoever watches one sees where the work goes on. The page has the same list. */
export const root = n => n.replace(/-(android|ios|duo|ipad|tester|test|\d+)$/, '');
export const family = name => name ? [...rooms.values()].filter(r => r.name && root(r.name) === root(name)) : [room(name)];
/** The room to look at: this one, or while its phone is off another of the project whose phone is on, the last used first. Otherwise somebody who opened the page
    in the middle of the work saw that no simulator is on, and the phone beside it was as good as hidden. */
export const seat = r => r.now || !r.name ? r : family(r.name).filter(x => x.now).sort((a, b) => (b.last?.time || 0) - (a.last?.time || 0))[0] || r;
/** After a restart of this tool: the phones of the project that are still on. */
export const wakeAll = async r => { await r.wake(); for (const n of Object.keys(kept || {})) if (r.name && n !== r.name && root(n) === root(r.name)) await room(n).wake(); };
/** Where something happened last: what a Dispatch that does not name its project is shown. */
export const latest = () => [...rooms.values()].filter(r => r.last).sort((a, b) => b.last.time - a.last.time)[0] || null;
/** Names are the project's folder; without one there is a room for whoever does not say. */
export function room(name = '') { const n = String(name).trim().toLowerCase().slice(0, 80); let r = rooms.get(n); if (!r) { if (rooms.size > 200) throw fail('Too many projects', 429); rooms.set(n, r = new Room(n)); } return r; }
export const release = () => { for (const p of phones.values()) p.release(); };
