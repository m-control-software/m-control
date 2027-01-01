// What it costs to read the sessions of Claude Code all day: 20 made-up session files for 20 processes
// that run, and 500 for processes that are gone, in a throwaway folder. It reads no real session.
//
//   pnpm build
//   node scripts/measure-sessions.mjs
//
// It prints numbers next to their budgets and fails for none of them: what a machine needs says as much
// about the machine. What does not depend on one, such as how many files are opened, is in the tests of
// packages/agents. Why these budgets: the design of the change b-109-claude-sessions-as-tiles in openspec/.

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';

const SESSIONS = 20;
const LEFT_BEHIND = 500;
const READS = 60;
const MANY_READS = 1000;
const CPU_MS = 20;
const HELPER_MB = 150;
const GROWTH_MB = 5;
const isWindows = process.platform === 'win32';

const agents = fileURLToPath(
  new URL('../packages/agents/dist/index.js', import.meta.url)
);
if (!existsSync(agents)) {
  console.error("measure-sessions: there is no build. Run 'pnpm build' first.");
  process.exit(1);
}
const { claudeSource } = createRequire(import.meta.url)(agents);

const powershell = (command) =>
  execFileSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', command],
    {
      encoding: 'utf8',
      windowsHide: true,
      // PowerShell 7 leaves its own modules there, and 5.1 cannot load them.
      env: Object.fromEntries(
        Object.entries(process.env).filter(
          ([key]) => !/^psmodulepath$/i.test(key)
        )
      ),
    }
  ).trim();

/** As Claude Code writes them. */
function startTimesOf(pids) {
  if (isWindows)
    return powershell(
      `foreach ($id in ${pids.join(',')}) { (Get-Process -Id $id).StartTime.ToFileTimeUtc() }`
    ).split(/\s+/);
  if (process.platform !== 'linux') return pids.map(() => '1');
  return pids.map((pid) => {
    const line = readFileSync(`/proc/${pid}/stat`, 'utf8');
    return line.slice(line.lastIndexOf(')') + 2).split(' ')[19];
  });
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);
setFlagsFromString('--expose_gc');
const gc = runInNewContext('gc');

const home = mkdtempSync(join(tmpdir(), 'measure-sessions-'));
const children = [];
let source;
try {
  for (let i = 0; i < SESSIONS; i++) {
    const child = spawn(
      process.execPath,
      ['-e', 'setInterval(() => {}, 1e6)'],
      {
        stdio: 'ignore',
        windowsHide: true,
      }
    );
    children.push(child);
    await once(child, 'spawn');
  }
  const pids = children.map(({ pid }) => pid);
  const starts = startTimesOf(pids);
  const folder = join(home, '.claude', 'sessions');
  mkdirSync(folder, { recursive: true });
  const write = (pid, procStart) =>
    writeFileSync(
      join(folder, `${pid}.json`),
      JSON.stringify({
        pid,
        sessionId: `made-up-${pid}`,
        cwd: join(home, 'work'),
        entrypoint: 'cli',
        status: 'busy',
        statusUpdatedAt: Date.now(),
        procStart,
      })
    );
  pids.forEach((pid, i) => write(pid, starts[i]));
  // PIDs that no process gets.
  for (let i = 0; i < LEFT_BEHIND; i++) write(2 ** 30 + i, starts[0]);

  let helper = null;
  source = claudeSource({
    env: { SystemRoot: process.env.SystemRoot },
    home,
    platform: process.platform,
    clock: {
      wall: Date.now,
      elapsed: () => performance.now(),
      after: (ms, act) => {
        const timer = setTimeout(act, ms);
        return () => clearTimeout(timer);
      },
    },
    onNotice: (notice) => {
      if (notice.about !== 'start-times') return;
      console.log(`The helper for start times: ${notice.is}.`);
      if (notice.is === 'ready') helper = notice.pid;
    },
  });
  const { signal } = new AbortController();
  const read = async () => (await source.source.read(signal, [])).sessions;
  const began = performance.now();
  /** The files of the first look wait for the helper, for 10 s at most. */
  let sessions = await read();
  while (
    sessions.length < SESSIONS ||
    (isWindows && !helper && performance.now() - began < 60_000)
  ) {
    await pause(500);
    sessions = await read();
  }
  const verified = sessions.filter(({ process: is }) => is === 'running');
  console.log(
    `${sessions.length} sessions, ${verified.length} of them verified, after ${((performance.now() - began) / 1000).toFixed(1)} s. ${LEFT_BEHIND} files are of processes that are gone.`
  );

  const times = async (count) => {
    const cpu = process.cpuUsage();
    const start = performance.now();
    for (let i = 0; i < count; i++) await read();
    const { user, system } = process.cpuUsage(cpu);
    return {
      cpu: (user + system) / 1000 / count,
      real: (performance.now() - start) / count,
    };
  };
  const one = await times(READS);
  console.log(
    `One read, of ${READS}: ${one.cpu.toFixed(1)} ms of CPU, ${one.real.toFixed(1)} ms in all. Budget: ${CPU_MS} ms of CPU, once a second.`
  );
  console.log(
    `That is ${((one.cpu * 3600) / 1000).toFixed(0)} s of CPU in an hour.`
  );

  gc();
  const before = process.memoryUsage().heapUsed;
  await times(MANY_READS);
  gc();
  const { heapUsed, rss } = process.memoryUsage();
  console.log(
    `${MANY_READS} more reads: the heap has grown by ${mb(heapUsed - before)} MB. Budget: ${GROWTH_MB} MB. This process has ${mb(rss)} MB.`
  );

  if (helper) {
    const [working, own, cpu] = powershell(
      `$p = Get-Process -Id ${helper}; $p.WorkingSet64; $p.PrivateMemorySize64; [int]($p.CPU * 1000)`
    )
      .split(/\s+/)
      .map(Number);
    console.log(
      `The helper: ${mb(working)} MB, ${mb(own)} MB of its own. Budget: ${HELPER_MB} MB. ${cpu} ms of CPU for its start and all these reads.`
    );
  } else console.log('No helper runs here: only Windows needs one.');
} finally {
  source?.stop();
  for (const child of children) child.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true, maxRetries: 10 });
}
