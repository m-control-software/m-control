import { fork } from 'node:child_process';
import { globSync, readFileSync, readdirSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

/**
 * Ctrl+C in a script that has started a hub and a browser: neither stays, and no folder. Each run has a
 * temp folder of its own, and everything that it starts knows it.
 *
 * On Linux, as a terminal does it: the script gets SIGINT, and so does each command that it waits for. On
 * Windows no process can send that to another one, so the script is told to act as if it had come. That
 * the console brings it there is for a person to try.
 */
const IS_WINDOWS = process.platform === 'win32';

/**
 * Runs in the script, before it. The script has a group of its own, so Ctrl+C in `pnpm e2e` does not reach it, and
 * Playwright ends this worker without the `finally` below. So the script does what it does after Ctrl+C when its
 * channel to the worker is gone, and it always takes its temp folder away itself, with a word of what was in it.
 */
const BEFORE_THE_SCRIPT = `
  import { readdirSync, rmSync, writeSync } from 'node:fs';
  const temp = process.env.TMPDIR;
  // Before the script listens there is nothing to end.
  const interrupt = () => process.emit('SIGINT') || process.exit(130);
  process.on('message', interrupt);
  process.on('disconnect', interrupt);
  // Or a script that is done would wait for the worker.
  process.channel.unref();
  process.on('exit', () => {
    try {
      const left = readdirSync(temp);
      rmSync(temp, { recursive: true, force: true, maxRetries: 10 });
      writeSync(1, '\\nLEFT ' + JSON.stringify(left) + '\\n');
    } catch {
      // Nobody reads it any more, or the test misses that line and fails.
    }
  });
`;

const scriptAt = (name: string) =>
  fileURLToPath(new URL(`../../../scripts/${name}`, import.meta.url));

/** The command of every process that has this folder in its environment. Only Linux tells it. */
const processesOf = (folder: string) =>
  (IS_WINDOWS ? [] : readdirSync('/proc').filter((id) => /^\d+$/.test(id)))
    .map(Number)
    .flatMap((id) => {
      try {
        const read = (what: string) =>
          readFileSync(`/proc/${id}/${what}`, 'utf-8').replaceAll('\0', ' ');
        return read('environ').includes(folder)
          ? [{ id, command: read('cmdline') }]
          : [];
      } catch {
        // It has ended meanwhile, or it is somebody else's.
        return [];
      }
    });

/** Interrupts the script as soon as `isTime`, and gives what is there then and what has stayed. */
async function interrupt(
  script: string,
  args: string[],
  isTime: (temp: string, said: string) => boolean
) {
  const temp = await mkdtemp(join(tmpdir(), 'interrupted-'));
  const run = fork(scriptAt(script), args, {
    env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp },
    execArgv: [
      '--import',
      `data:text/javascript,${encodeURIComponent(BEFORE_THE_SCRIPT)}`,
    ],
    // A group of its own, as a terminal gives to each command.
    detached: !IS_WINDOWS,
    silent: true,
  });
  let said = '';
  for (const stream of [run.stdout, run.stderr])
    stream?.on('data', (text) => (said += text));
  // With all that it said.
  const exit = new Promise((resolve) => run.on('close', resolve));
  try {
    await expect
      .poll(() => run.exitCode !== null || isTime(temp, said), {
        intervals: [20],
        timeout: 20_000,
      })
      .toBe(true);
    const before = processesOf(temp).map(({ command }) => command);
    if (IS_WINDOWS) run.send('Ctrl+C');
    else process.kill(-run.pid!, 'SIGINT');
    const exitCode = await exit;
    const [, left] = /^LEFT (.+)$/m.exec(said) ?? [];
    return {
      before,
      after: {
        exitCode,
        said: said.replace(/^(.*\.png|LEFT .*)$/gm, '').trim(),
        processes: processesOf(temp).map(({ command }) => command),
        // Chrome can leave some of its own on Windows.
        folders: (JSON.parse(left ?? '["not known"]') as string[]).filter(
          (name) => /^(demo hub|smoke page|playwright|not known)/.test(name)
        ),
      },
    };
  } finally {
    for (const { id } of processesOf(temp))
      try {
        process.kill(id, 'SIGKILL');
      } catch {
        // It has just ended.
      }
    await rm(temp, { recursive: true, force: true, maxRetries: 10 });
  }
}

test('nothing stays behind after Ctrl+C', async () => {
  const shots = [
    '--scene=day,twenty,every-status,long-names',
    `--out=${test.info().outputPath('shots')}`,
  ];
  const has = (pattern: string) => (temp: string) =>
    globSync(pattern, { cwd: temp }).length > 0;
  const [shotAtStart, shot, pageAtStart, page] = await Promise.all([
    interrupt('ui-shot.mjs', shots, has('demo hub-*')),
    interrupt('ui-shot.mjs', shots, (_temp, said) => said.includes('.png')),
    interrupt('smoke-page.mjs', [], has('smoke page-*')),
    // A browser is signed in to the hub.
    interrupt(
      'smoke-page.mjs',
      [],
      has('smoke page-*/.m-control/state-dev/devices.json')
    ),
  ]);
  for (const { after } of [shotAtStart, shot, pageAtStart, page])
    expect(after).toEqual({
      exitCode: 130,
      said: 'Interrupted. It ends what it has started, please wait.',
      processes: [],
      folders: [],
    });
  // Or there was nothing to end.
  if (!IS_WINDOWS)
    for (const { before } of [shot, page]) {
      expect(before.join('\n')).toMatch(/hub\/dist\/bundle\/index\.js/);
      expect(before.join('\n')).toMatch(/--remote-debugging-/);
    }
});
