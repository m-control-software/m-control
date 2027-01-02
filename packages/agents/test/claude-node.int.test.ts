import { type ChildProcess, execFileSync, spawn } from 'child_process';
import { once } from 'events';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { namesOf, sessionFilesIn } from '../src/node/files';
import { logFilesIn } from '../src/node/logs';
import {
  type Command,
  startProgram,
  startTimeCommand,
} from '../src/node/powershell';
import {
  fileSources,
  registrySources,
  registryValue,
} from '../src/node/policy';
import { isThere, startedInProc } from '../src/node/proc';
import { openFolderCommand, showWindowCommand } from '../src/node/window';
import { policyIn } from '../src/claude-policy';
import type { Clock } from '../src/sources';
import { StartTimes, type StartTimesNotice } from '../src/start-times';
import { WindowHelpers } from '../src/window';

/** The files, the processes and the helper as they are. What is done with them: the unit tests. */

const WINDOWS = process.platform === 'win32';
/** The first PowerShell of a runner takes seconds. The helper itself has 60 s. */
const START_MS = 60_000;

let dir: string;
const running = new Set<ChildProcess>();
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claude node-'));
});
afterEach(async () => {
  for (const child of running) await end(child);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
});

async function start(script = 'setInterval(() => {}, 1000)') {
  const child = spawn(process.execPath, ['-e', script], { stdio: 'pipe' });
  running.add(child);
  await once(child, 'spawn');
  return child as typeof child & { pid: number };
}
async function end(child: ChildProcess) {
  running.delete(child);
  if (child.exitCode !== null || child.signalCode !== null) return;
  child.kill('SIGKILL');
  await once(child, 'exit');
}
async function until<T>(what: string, check: () => T | undefined | false) {
  const limit = Date.now() + START_MS;
  for (;;) {
    const found = check();
    if (found) return found;
    if (Date.now() > limit) throw new Error(`In vain: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

describe('a policy that may block hooks', () => {
  const managed = () => path.join(dir, 'managed');
  // Not the registry of whoever runs this: the last test asks for a key of its own.
  const look = async () =>
    policyIn(await fileSources(dir, process.env, 'linux', managed()));
  const write = (name: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  };
  const POLICY = '{"allowManagedHooksOnly": true}';

  it('is not there', async () => {
    expect(await look()).toEqual({ seen: null, isUnread: false });
    write('managed/managed-settings.d/.hidden.json', POLICY);
    write('managed/managed-settings.d/10.json.bak', POLICY);
    expect(await look()).toEqual({ seen: null, isUnread: false });
  });

  it.each([
    ['remote-settings.json', 'server'],
    ['managed/managed-settings.json', 'computer'],
    ['managed/managed-settings.d/10-hooks.json', 'computer'],
  ])('is found in %s', async (name, place) => {
    write(name, POLICY);
    const seen = { setting: 'allowManagedHooksOnly', place };
    expect(await look()).toEqual({ seen, isUnread: false });
  });

  it.each(['managed/managed-settings.json', 'managed/managed-settings.d'])(
    'may be in %s, which cannot be read',
    async (name) => {
      // A folder in the place of a file, and a file in the place of a folder: no right is needed for that.
      if (name.endsWith('.d')) write(name, POLICY.replace('true', 'false'));
      else fs.mkdirSync(path.join(dir, name), { recursive: true });
      expect((await look()).seen).toBeNull();
      if (name.endsWith('.json')) expect((await look()).isUnread).toBe(true);
    }
  );

  it('has no registry to look at on another system than Windows', () => {
    expect(registrySources({}, 'linux')).toEqual([]);
    expect(registrySources({}, 'win32')).toHaveLength(2);
  });

  it.runIf(WINDOWS)('is asked of the registry only once', async () => {
    const [one] = registrySources(process.env, 'win32');
    expect(one.read()).toBe(one.read());
    await one.read();
  });

  it.runIf(WINDOWS)('is read from the registry', async () => {
    const key = `HKCU\\Software\\m-control-test-${process.pid}`;
    expect(await registryValue(process.env, key)).toBeNull();
    const reg = (...args: string[]) => execFileSync('reg.exe', args);
    reg('add', key, '/v', 'Settings', '/d', '{"disableAllHooks":true}', '/f');
    try {
      const read = () => registryValue(process.env, key);
      expect((await policyIn([{ place: 'registry', read }])).seen).toEqual({
        setting: 'disableAllHooks',
        place: 'registry',
      });
    } finally {
      reg('delete', key, '/f');
    }
  });
});

describe('the session files', () => {
  const signal = new AbortController().signal;
  const config = () => path.join(dir, 'config');
  const file = (name: string) => path.join(config(), 'sessions', name);
  const files = () => sessionFilesIn(config());

  it('are none without the folder, or without the config folder', async () => {
    expect(await files().names()).toBeNull();
    fs.mkdirSync(config());
    expect(await files().names()).toBeNull();
    fs.mkdirSync(path.join(config(), 'sessions'));
    expect(await files().names()).toEqual([]);
  });

  it('are listed, looked at and read', async () => {
    fs.mkdirSync(file(''), { recursive: true });
    fs.writeFileSync(file('12.json'), '{"ż":1}');
    expect(await files().names()).toEqual(['12.json']);
    expect(await files().look('12.json')).toEqual({ bytes: 8 });
    expect(await files().read('12.json', signal)).toBe('{"ż":1}');
  });

  it('can go away after the list', async () => {
    fs.mkdirSync(file(''), { recursive: true });
    expect(await files().look('12.json')).toBeNull();
    expect(await files().read('12.json', signal)).toBeNull();
  });

  it('cannot be listed when something else has the name of the folder', async () => {
    fs.mkdirSync(config());
    fs.writeFileSync(path.join(config(), 'sessions'), '');
    await expect(files().names()).rejects.toThrow();
  });

  it('are found through a link, and a link to nothing is a fault', async () => {
    const real = path.join(dir, 'real');
    fs.mkdirSync(path.join(real, 'sessions'), { recursive: true });
    fs.symlinkSync(real, config(), 'junction');
    expect(await files().names()).toEqual([]);
    fs.rmSync(real, { recursive: true });
    await expect(files().names()).rejects.toThrow();
  });

  it('are no links, no pipes and no folders', async () => {
    fs.mkdirSync(file('13.json'), { recursive: true });
    expect(await files().look('13.json')).toBeNull();
    if (WINDOWS) return;
    fs.writeFileSync(file('12.x.key'), 'secret');
    fs.symlinkSync(file('12.x.key'), file('12.json'));
    execFileSync('mkfifo', [file('14.json')]);
    expect(await files().look('12.json')).toBeNull();
    expect(await files().look('14.json')).toBeNull();
  });

  it('are in a home folder that can have two names', () => {
    const link = path.join(dir, 'link');
    fs.symlinkSync(dir, link, 'junction');
    expect(namesOf(link)).toEqual([link, fs.realpathSync.native(dir)]);
    const nothing = path.join(dir, 'nothing');
    expect(namesOf(nothing)).toEqual([nothing]);
  });
});

describe('the logs', () => {
  const KB = 1024;
  const config = () => path.join(dir, 'config');
  const log = (name: string) => path.join(config(), 'projects', 'shop', name);
  const logs = () => logFilesIn(config());
  const end = async (name: string, bytes = 256 * KB) =>
    logs().readEnd('shop', name, bytes);

  it('are in no folder without a turn, and then in one for each project', async () => {
    expect(await logs().folders()).toBeNull();
    fs.mkdirSync(log(''), { recursive: true });
    expect(await logs().folders()).toEqual(['shop']);
    fs.rmSync(path.join(config(), 'projects'), { recursive: true });
    fs.writeFileSync(path.join(config(), 'projects'), '');
    await expect(logs().folders()).rejects.toThrow();
  });

  it('are looked at and read, also while one grows', async () => {
    fs.mkdirSync(log(''), { recursive: true });
    fs.writeFileSync(log('a.jsonl'), 'ż\n');
    const first = await logs().look('shop', 'a.jsonl');
    expect(first).toMatchObject({ isFile: true, bytes: 3 });
    expect(await end('a.jsonl')).toEqual({ text: 'ż\n', isWhole: true });
    fs.appendFileSync(log('a.jsonl'), 'two\n');
    // More than at the look: the end is where it is now.
    expect(await end('a.jsonl')).toEqual({ text: 'ż\ntwo\n', isWhole: true });
    expect(await end('a.jsonl', 4)).toEqual({ text: 'two\n', isWhole: false });
    expect(await logs().look('shop', 'a.jsonl')).toMatchObject({ bytes: 7 });
    fs.utimesSync(log('a.jsonl'), 1, 1);
    expect(await logs().look('shop', 'a.jsonl')).toMatchObject({
      changedAt: 1000,
    });
  });

  it('can be gone, before the look and after it', async () => {
    fs.mkdirSync(log(''), { recursive: true });
    fs.writeFileSync(path.join(config(), 'projects', 'a file'), '');
    expect(await logs().look('shop', 'a.jsonl')).toBeNull();
    expect(await logs().look('nothing', 'a.jsonl')).toBeNull();
    expect(await logs().look('a file', 'a.jsonl')).toBeNull();
    expect(await end('a.jsonl')).toBeNull();
  });

  it('can be very large, and only the end of one is read', async () => {
    fs.mkdirSync(log(''), { recursive: true });
    // A hole, which takes no place on most disks.
    fs.writeFileSync(log('a.jsonl'), '');
    fs.truncateSync(log('a.jsonl'), 300 * KB * KB);
    fs.appendFileSync(log('a.jsonl'), '\nthe end\n');
    const { text, isWhole } = (await end('a.jsonl'))!;
    expect(isWhole).toBe(false);
    expect(text).toHaveLength(256 * KB);
    expect(text.endsWith('\nthe end\n')).toBe(true);
  });

  it('are read at a place, and how large one is does not matter', async () => {
    fs.mkdirSync(log(''), { recursive: true });
    fs.writeFileSync(log('a.jsonl'), '');
    fs.truncateSync(log('a.jsonl'), 300 * KB * KB);
    fs.appendFileSync(log('a.jsonl'), '\nżółć\n');
    const at = async (from: number, bytes: number) =>
      (await logs().readAt('shop', 'a.jsonl', from, bytes))?.toString();
    expect(await at(300 * KB * KB, 6)).toBe('\nżół'.slice(0, 3) + '\ufffd');
    expect(await at(300 * KB * KB + 1, 9)).toBe('żółć\n');
    // Fewer at the end, and none behind it. What is added later is there the next time.
    expect(await at(300 * KB * KB + 9, 100)).toBe('\n');
    expect(await at(300 * KB * KB + 10, 100)).toBe('');
    fs.appendFileSync(log('a.jsonl'), 'two\n');
    expect(await at(300 * KB * KB + 10, 100)).toBe('two\n');
    expect(await logs().readAt('shop', 'b.jsonl', 0, 1)).toBeNull();
    await expect(logs().readAt('shop', '', 0, 1)).rejects.toThrow();
  });

  it('are no links, no pipes and no folders', async () => {
    fs.mkdirSync(log('folder.jsonl'), { recursive: true });
    const isFile = async (name: string) =>
      (await logs().look('shop', name))?.isFile;
    expect(await isFile('folder.jsonl')).toBe(false);
    if (WINDOWS) return;
    fs.writeFileSync(log('secret'), 'secret');
    fs.symlinkSync(log('secret'), log('link.jsonl'));
    fs.symlinkSync(log('nothing'), log('to-nothing.jsonl'));
    execFileSync('mkfifo', [log('pipe.jsonl')]);
    expect(await isFile('link.jsonl')).toBe(false);
    expect(await isFile('to-nothing.jsonl')).toBe(false);
    expect(await isFile('pipe.jsonl')).toBe(false);
  });

  it('are read while another process has one open to write to it', async () => {
    fs.mkdirSync(log(''), { recursive: true });
    const child = await start(
      `const fs = require('fs');
      const log = fs.openSync(${JSON.stringify(log('a.jsonl'))}, 'a');
      fs.writeSync(log, 'one\\n');
      process.stdin.once('data', () => fs.writeSync(log, 'two\\n'));
      setInterval(() => {}, 1000);`
    );
    const text = () =>
      fs.existsSync(log('a.jsonl')) && fs.readFileSync(log('a.jsonl'), 'utf-8');
    await until('it has written', () => text() === 'one\n');
    expect(await end('a.jsonl')).toEqual({ text: 'one\n', isWhole: true });
    child.stdin!.write('go on');
    await until('it has gone on', () => text() === 'one\ntwo\n');
    expect(await end('a.jsonl')).toEqual({
      text: 'one\ntwo\n',
      isWhole: true,
    });
    const part = await logs().readAt('shop', 'a.jsonl', 4, 100);
    expect(part?.toString()).toBe('two\n');
  });
});

describe('a process', () => {
  it('is there until it ends', async () => {
    const child = await start();
    expect(isThere(child.pid)).toBe(true);
    // Others are there too, and belong to somebody else.
    if (!WINDOWS) expect(isThere(1)).toBe(true);
    expect(isThere(2 ** 30)).toBe(false);
    expect(isThere(9_999_999_999)).toBe(false);
    if (WINDOWS) return; // It gives the PID to another one at once.
    await end(child);
    expect(isThere(child.pid)).toBe(false);
  });

  it.runIf(process.platform === 'linux')(
    'has a start time in /proc, and none after its end',
    async () => {
      const child = await start();
      const found = await startedInProc([child.pid, 2 ** 30, process.pid]);
      expect([...found.keys()]).toEqual([child.pid, process.pid]);
      const [ofChild, ofTest] = [...found.values()].map(Number);
      const line = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf-8');
      expect(line.split(' ')[21]).toBe(String(ofChild));
      expect(ofChild).toBeGreaterThan(ofTest);
      await end(child);
      expect([...(await startedInProc([child.pid])).keys()]).toEqual([]);
    }
  );
});

describe.runIf(WINDOWS)(
  'the helper that shows a window, as the PowerShell of Windows',
  () => {
    const clock: Clock = {
      wall: Date.now,
      elapsed: () => performance.now(),
      after: (ms, act) => {
        const timer = setTimeout(act, ms);
        return () => clearTimeout(timer);
      },
    };
    /** Both of them, with a first statement of their own. */
    const helpers = (first = '') => {
      const made = (command: Command | null) => {
        const { args, ...rest } = command as Command;
        const script = first + args.at(-1);
        return startProgram(
          { ...rest, args: [...args.slice(0, -1), script] },
          'close'
        );
      };
      return new WindowHelpers({
        clock,
        showWindow: made(showWindowCommand(process.env)),
        openFolder: made(openFolderCommand(process.env)),
      });
    };
    const START = '134282370000000000';

    it(
      'says what it found, also when that is nothing',
      async () => {
        const { pid } = await start();
        const its = helpers();
        expect(await its.show({ pid, startTime: START })).toEqual({
          outcome: 'ended',
          program: null,
        });
        expect(await its.openFolder(path.join(dir, 'gone ł'))).toEqual({
          outcome: 'no-folder',
          program: null,
        });
      },
      START_MS
    );

    // As a policy of a company sets it. Nothing gets around that, and the user hears that it did not work.
    it(
      'says nothing in Constrained Language Mode, and that is a failure',
      async () => {
        const { pid } = await start();
        const its = helpers(
          "$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'; "
        );
        const began = Date.now();
        const failed = { outcome: 'failed', program: null };
        expect(await its.show({ pid, startTime: START })).toEqual(failed);
        expect(await its.openFolder(dir)).toEqual(failed);
        // Long before the limit, so he does not wait for it.
        expect(Date.now() - began).toBeLessThan(START_MS / 3);
      },
      START_MS
    );
  }
);

describe('the helper', () => {
  const clock: Clock = {
    wall: Date.now,
    elapsed: () => performance.now(),
    after: (ms, act) => {
      const timer = setTimeout(act, ms);
      return () => clearTimeout(timer);
    },
  };
  let times: StartTimes | undefined;
  afterEach(() => times?.stop());

  function helper(command: Command | null) {
    const told: StartTimesNotice[] = [];
    times = new StartTimes({
      ownPid: process.pid,
      clock,
      start: startProgram(command),
      onNotice: (notice) => told.push(notice),
    });
    const its = times;
    return {
      told,
      ask: async (...pids: number[]) => [...(await its.started(pids))],
      /** Until it has said so, and the word that it said. */
      heard: (n = 1) => until('the helper says something', () => told[n - 1]),
      stop: () => its.stop(),
    };
  }

  /** In the place of PowerShell. */
  const program = (script: string): Command => ({
    file: process.execPath,
    args: ['-e', script],
    env: process.env,
  });
  const ANSWERS = `require('readline').createInterface({ input: process.stdin })
    .on('line', (pid) => console.log(pid + ' 134115264000000000'))`;

  it('answers, and is gone after it was stopped', async () => {
    const h = helper(program(ANSWERS));
    expect(await h.ask(12)).toEqual([]);
    expect(await h.heard()).toMatchObject({ is: 'ready' });
    expect(await h.ask(12, 13)).toEqual([
      [12, '134115264000000000'],
      [13, '134115264000000000'],
    ]);
    const { pid } = h.told[0] as { pid: number };
    h.stop();
    await until('it is gone', () => !isThere(pid));
  });

  it('ends', async () => {
    const h = helper(program(''));
    await h.ask(12);
    expect(await h.heard()).toEqual({ is: 'ended' });
  });

  it('does not exist', async () => {
    const h = helper({ ...program(''), file: path.join(dir, 'nothing') });
    await h.ask(12);
    expect(await h.heard()).toEqual({ is: 'not-started' });
  });

  it('is not looked for when nothing says where Windows is', async () => {
    const h = helper(startTimeCommand({}));
    await h.ask(12);
    expect(h.told).toEqual([{ is: 'not-started' }]);
  });

  it('ends by itself when whoever started it was killed', async () => {
    const child = `const child = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(ANSWERS)}],
      { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
      console.log(child.pid); setInterval(() => {}, 1000);`;
    const parent = await start(child);
    let text = '';
    parent.stdout?.on('data', (chunk) => (text += chunk));
    const pid = Number(await until('it has a child', () => text.trim()));
    expect(isThere(pid)).toBe(true);
    await end(parent);
    await until('the child is gone', () => !isThere(pid));
  });

  describe.runIf(WINDOWS)('as the PowerShell of Windows', () => {
    const windows = () => startTimeCommand(process.env) as Command;
    /** The same with a first statement of its own. */
    const after = (statement: string): Command => {
      const { args, ...rest } = windows();
      return {
        ...rest,
        args: [...args.slice(0, -1), `${statement}; ${args.at(-1)}`],
      };
    };

    it(
      'knows when a process started, and nothing of one that is not there',
      async () => {
        const before = Date.now();
        const child = await start();
        const h = helper(windows());
        await h.ask(child.pid);
        expect(await h.heard()).toMatchObject({ is: 'ready' });
        const [[pid, started], other] = await h.ask(child.pid, 2 ** 30);
        expect(pid).toBe(child.pid);
        const ms = Number(
          (BigInt(started as string) - 116_444_736_000_000_000n) / 10_000n
        );
        // The clock of the kernel ticks every 16 ms.
        expect(ms).toBeGreaterThanOrEqual(before - 50);
        expect(ms).toBeLessThanOrEqual(Date.now());
        expect(other).toEqual([2 ** 30, null]);
      },
      START_MS + 20_000
    );

    it(
      'fails where a policy allows only the constrained language, and nothing else does',
      async () => {
        const h = helper(
          after(
            "$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'"
          )
        );
        await h.ask(process.pid);
        const { is } = await h.heard();
        expect(['ended', 'nonsense', 'silent']).toContain(is);
        expect(await h.ask(process.pid)).toEqual([]);
      },
      START_MS + 20_000
    );
  });
});
