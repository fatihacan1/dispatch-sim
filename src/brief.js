// What an agent is told is read by a model and paid for by the word: enough to act on, and how to ask for the rest.
export const cut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** The screen, a line for each thing: kind, words, value, and the place to tap. What only repeats what stands inside it is left out. */
export function lines(list, most = 80) {
  const said = new Set(), out = [];
  for (const e of list) {
    const words = cut(e.label, 80), value = e.value && e.value !== e.label ? ` = ${cut(e.value, 60)}` : '', id = e.id ? ` #${cut(e.id, 40)}` : '', key = `${words}${value}|${e.x},${e.y}`; if (said.has(key)) continue; said.add(key);
    out.push(`${e.type || 'Thing'} ${words ? `"${words}"` : '(no words)'}${value}${id}${e.enabled === false ? ' (off)' : ''} @${e.x},${e.y}`);
  }
  return { elements: out.slice(0, most), ...out.length > most && { more: out.length - most } };
}
/** The end of a log: what comes again and again is said once, with how often. */
export function tail(text, { most = 40, wide = 220 } = {}) {
  const bare = l => l.replace(/^[\d\-:.+T ]+/, '').replace(/\[?\d+[:\d a-fx]*\]?/g, ''), out = [];
  for (const l of String(text).split(/\r?\n/).filter(l => l.trim())) { const k = bare(l), was = out.at(-1); if (was?.k === k) { was.l = l; was.n++; } else out.push({ k, l, n: 1 }); }
  const kept = out.slice(-most); return { lines: kept.map(o => cut(o.l, wide) + (o.n > 1 ? ` (${o.n} times)` : '')), ...out.length > most && { earlier: out.length - most } };
}
/** The labels to choose from when the wanted one is not there. */
export const names = list => [...new Set(list.map(e => cut(e.label, 32)).filter(Boolean))].slice(0, 14).join(' | ');
