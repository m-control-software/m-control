// Temporary, for the trial of B-142. Stands where the hub stands: it starts a program when it is asked, and answers what that said.
const { createServer } = require('node:http');
const { spawn } = require('node:child_process');
const { writeFileSync } = require('node:fs');
const env = { ...process.env };
for (const key of Object.keys(env))
  if (/^psmodulepath$/i.test(key)) delete env[key];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (d) => (body += d));
  req.on('end', () => {
    const { file, args, loose } = JSON.parse(body);
    if (loose) {
      spawn(file, args, {
        windowsVerbatimArguments: true,
        detached: true,
        stdio: 'ignore',
      }).unref();
      return res.end('{}');
    }
    const start = Date.now();
    const child = spawn(file, args, {
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const timer = setTimeout(() => child.kill(), 20000);
    child.on('close', () => {
      clearTimeout(timer);
      res.end(
        JSON.stringify({
          out: out.trim().replace(/\s+/g, ' '),
          ms: Date.now() - start,
        })
      );
    });
  });
});
server.listen(0, '127.0.0.1', () =>
  writeFileSync(process.argv[2], `${server.address().port} ${process.pid}`)
);
setTimeout(() => process.exit(0), 600000);
