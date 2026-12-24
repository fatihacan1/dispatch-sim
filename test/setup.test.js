import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path';
import { PIECES, fetchTo, sha1 } from '../src/setup.js';
test('every piece of Android has a fixed version, a size and a check', () => { for (const p of PIECES) { assert.match(p.url, /[\d_]\.?.*\.zip$/); assert.match(p.sha1, /^[\da-f]{40}$/); assert.ok(p.size > 1e6); assert.ok(!/latest|beta/.test(p.url)); } });
test('a download that was cut goes on where it stopped', async () => {
  const all = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251)), asked = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsim-')), file = path.join(dir, 'x.zip');
  const s = http.createServer((q, r) => { const from = Number(/bytes=(\d+)-/.exec(q.headers.range || '')?.[1] || 0); asked.push(from); r.writeHead(from ? 206 : 200, { 'content-length': all.length - from }); if (asked.length === 1) { r.write(all.subarray(0, 2000)); setTimeout(() => r.destroy(), 100); } else r.end(all.subarray(from)); });
  await new Promise(r => s.listen(0, '127.0.0.1', r)); try { await fetchTo(`http://127.0.0.1:${s.address().port}/`, file, all.length); assert.ok(fs.readFileSync(file).equals(all)); assert.deepEqual(asked, [0, 2000]); assert.match(await sha1(file), /^[\da-f]{40}$/); } finally { s.close(); fs.rmSync(dir, { recursive: true }); }
});
