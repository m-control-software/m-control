// What it costs to read the sessions of Claude Code all day: 20 made-up session files with their logs for
// 20 processes that run, and 500 files for processes that are gone, in a throwaway folder. It reads no
// real session.
//
//   pnpm build
//   node scripts/measure-sessions.mjs
//   node scripts/measure-sessions.mjs --profiles
//   node scripts/measure-sessions.mjs --logs
//
// With --profiles the same files are in three config folders, as with three profiles of Claude Code. One
// read is then one of each.
//
// With --logs it does something else: it reads the ends of the real logs of this machine, and prints how
// far their last messages are from the end. The hub reads only the last 256 kB. It prints numbers and
// nothing else: no text, no name and no path.
//
// It prints numbers next to their budgets and fails for none of them: what a machine needs says as much
// about the machine. What does not depend on one, such as how many files are opened, is in the tests of
// packages/agents. Why these budgets: the designs of the changes
// b-109-claude-sessions-as-tiles and b-203-claude-code-observer in openspec/.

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
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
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
const LOG_BYTES = 1024 * 1024;
const END_BYTES = 256 * 1024;
/** A log with no message in so many bytes is not looked through any further. */
const MOST_BYTES = 64 * 1024 * 1024;
const isWindows = process.platform === 'win32';

const args = process.argv.slice(2);
if (args.length > 1 || !['--logs', '--profiles', undefined].includes(args[0])) {
  // Not the argument: nobody knows what it is.
  console.error(
    'measure-sessions: the only options are --profiles and --logs, one at a time.'
  );
  process.exit(2);
}
const PROFILES = args[0] === '--profiles' ? 3 : 1;
/** The real logs of this machine, as numbers. */
async function measureLogs() {
  const projects = join(
    process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'),
    'projects'
  );

  /** From the start of its last message to its end, in bytes. null: it has none. */
  async function wayOf(file) {
    const log = await fs.open(file);
    try {
      const { size } = await log.stat();
      for (let bytes = END_BYTES; ; bytes *= 4) {
        const from = Math.max(0, size - bytes);
        const buffer = Buffer.alloc(size - from);
        await log.read(buffer, 0, buffer.length, from);
        // Line by line, by the rule of the hub.
        let last = null;
        let start = from === 0 ? 0 : buffer.indexOf(10) + 1;
        for (;;) {
          const end = buffer.indexOf(10, start) + 1;
          if (end === 0) break;
          const line = buffer.toString('utf8', start, end);
          const message = lastMessageIn(line, true);
          if (message && (!last || message.at >= last.at))
            last = { at: message.at, way: buffer.length - start };
          start = end;
        }
        if (last) return last.way;
        if (from === 0 || bytes >= MOST_BYTES) return null;
      }
    } finally {
      await log.close();
    }
  }

  const ways = [];
  let notRead = 0;
  try {
    const folders = existsSync(projects) ? await fs.readdir(projects) : [];
    for (const folder of folders) {
      const files = await fs
        .readdir(join(projects, folder), { withFileTypes: true })
        .catch(() => []);
      for (const file of files)
        if (file.isFile() && file.name.endsWith('.jsonl'))
          await wayOf(join(projects, folder, file.name)).then(
            (way) => ways.push(way),
            () => (notRead += 1)
          );
    }
  } catch {
    // The error has the path.
    console.error(
      'measure-sessions: the logs of Claude Code cannot be listed. Look whether the folder `projects` in its config folder can be opened.'
    );
    process.exit(1);
  }
  const found = ways.filter((way) => way !== null);
  const far = found.filter((way) => way > END_BYTES).length;
  const longest = Math.ceil(found.reduce((a, b) => Math.max(a, b), 0) / 1024);
  console.log(
    `${ways.length} logs, and ${found.length} of them have a message. ${notRead} more could not be read.`
  );
  console.log(
    `The longest way from the start of a last message to the end is ${longest} kB, and ${far} of them ${far === 1 ? 'is' : 'are'} further than the ${END_BYTES / 1024} kB that the hub reads.`
  );
}

const agents = fileURLToPath(
  new URL('../packages/agents/dist/index.js', import.meta.url)
);
if (!existsSync(agents)) {
  console.error("measure-sessions: there is no build. Run 'pnpm build' first.");
  process.exit(1);
}
/** What is done with the logs. The code of the package asks for these functions at each call. */
const logs = { looks: 0, reads: 0 };
for (const [name, count] of [
  ['lstat', 'looks'],
  ['open', 'reads'],
]) {
  const real = fs[name];
  fs[name] = (path, ...more) => {
    if (String(path).endsWith('.jsonl')) logs[count] += 1;
    return real(path, ...more);
  };
}
const { claudeSources, lastMessageIn, profilesIn } = createRequire(
  import.meta.url
)(agents);
if (args[0] === '--logs') {
  await measureLogs();
  process.exit();
}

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
let claude;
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
  const folders = Array.from({ length: PROFILES }, (_, i) =>
    join(home, i === 0 ? '.claude' : `profile-${i}`)
  );
  for (const folder of folders)
    mkdirSync(join(folder, 'sessions'), { recursive: true });
  const write = (pid, procStart, i) =>
    writeFileSync(
      join(folders[i % PROFILES], 'sessions', `${pid}.json`),
      JSON.stringify({
        pid,
        sessionId: `made-up-${pid}`,
        cwd: join(home, 'work'),
        entrypoint: 'cli',
        status: 'idle',
        statusUpdatedAt: Date.now(),
        procStart,
      })
    );
  pids.forEach((pid, i) => write(pid, starts[i], i));
  // A log for each, as long as a long day makes it. Its last line is the end of a turn.
  const line = (type, text) =>
    `${JSON.stringify({ type, timestamp: new Date().toISOString(), message: { role: type, stop_reason: 'end_turn', content: [{ type: 'text', text }] } })}\n`;
  const log =
    line('user', 'x'.repeat(2000)).repeat(Math.ceil(LOG_BYTES / 2000)) +
    line('assistant', 'The answer.');
  pids.forEach((pid, i) => {
    const project = join(folders[i % PROFILES], 'projects', 'work');
    mkdirSync(project, { recursive: true });
    writeFileSync(join(project, `made-up-${pid}.jsonl`), log);
  });
  // PIDs that no process gets.
  for (let i = 0; i < LEFT_BEHIND; i++) write(2 ** 30 + i, starts[0], i);

  let helper = null;
  const config = {
    agents: { claude: { profiles: folders.slice(1).map((dir) => ({ dir })) } },
  };
  claude = claudeSources({
    profiles: profilesIn(config, { home, platform: process.platform }).claude,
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
  const read = async () =>
    (
      await Promise.all(claude.sources.map((source) => source.read(signal, [])))
    ).flatMap(({ sessions }) => sessions);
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
    `${sessions.length} sessions, ${verified.length} of them verified, after ${((performance.now() - began) / 1000).toFixed(1)} s. ${LEFT_BEHIND} files are of processes that are gone. All are in ${PROFILES} config ${PROFILES === 1 ? 'folder' : 'folders'}.`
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
  console.log(
    `So far ${logs.looks} looks at a log and ${logs.reads} reads of one. Budget: ${SESSIONS} reads, as long as no log changes.`
  );
  Object.assign(logs, { looks: 0, reads: 0 });
  const one = await times(READS);
  console.log(
    `One read, of ${READS}: ${one.cpu.toFixed(1)} ms of CPU, ${one.real.toFixed(1)} ms in all. Budget: ${CPU_MS} ms of CPU, once a second.`
  );
  console.log(
    `In these ${READS} reads: ${logs.looks} looks at a log and ${logs.reads} reads of one. Budget: ${READS * SESSIONS} and 0.`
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
  claude?.stop();
  for (const child of children) child.kill('SIGKILL');
  rmSync(home, { recursive: true, force: true, maxRetries: 10 });
}
