// Which error codes does a client of a pipe get while its server comes and goes?
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
import { fileURLToPath } from 'node:url';
const name = `\\\\.\\pipe\\b127-${process.pid}`;
const counts = {};
let done = false;
const one = () => new Promise((resolve) => {
  let connected = false, got = '';
  const socket = net.connect(name);
  const finish = (what) => { clearTimeout(timer); socket.destroy(); counts[what] = (counts[what] ?? 0) + 1; resolve(); };
  const timer = setTimeout(() => finish('TIMEOUT 3000 connected=' + connected), 3000);
  socket.on('connect', () => { connected = true; socket.write('{"command":"status"}\n'); });
  socket.on('data', (c) => { got += c; if (got.includes('\n')) finish('line'); });
  socket.on('error', (e) => finish(`error ${e.syscall} ${e.code} connected=${connected} got=${got.length}`));
  socket.on('close', () => finish(`close connected=${connected} got=${got.length}`));
});
const clients = Array.from({ length: 12 }, async () => { while (!done) { await one(); await new Promise(setImmediate); } });
const end = Date.now() + Number(process.argv[2]) * 1000;
while (Date.now() < end) {
  const child = spawn(process.execPath, [fileURLToPath(new URL('pipe-server.mjs', import.meta.url)), name], { stdio: 'ignore' });
  await once(child, 'exit');
}
done = true;
await Promise.all(clients);
console.log('CODES', JSON.stringify(counts, null, 1));
