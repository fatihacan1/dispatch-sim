// Windows only: starts a program and ends at once. The program has no living parent then, so it stays on when Dispatch restarts this tool, like on the Mac.
import { spawn } from 'node:child_process'; import fs from 'node:fs';
const [log, file, ...args] = process.argv.slice(2), out = fs.openSync(log, 'w');
const child = spawn(file, args, { detached: true, windowsHide: true, stdio: ['ignore', out, out] });
child.on('error', e => { fs.writeSync(out, `ERROR ${e.message}\n`); process.exit(1); }); child.on('spawn', () => { child.unref(); process.stdout.write(String(child.pid), () => process.exit(0)); });
