import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/record-claude-sessions.mjs as the owner runs it: once, by hand, on Windows. The
 * test presses the keys of the guide and is Claude Code too: it writes the files of made-up
 * sessions, and each has a program that really runs. The home folder is a temporary one.
 * What gets into a recording is in test/record-claude-sessions.test.ts.
 */

const SCRIPT = path.resolve(
  __dirname,
  '..',
  'scripts',
  'record-claude-sessions.mjs'
);
const windows = process.platform === 'win32';

type Line = Record<string, unknown> & {
  fields?: Record<string, unknown>;
  lines?: Array<Record<string, unknown>>;
};
interface Situation {
  name: string;
  title: string;
  app?: boolean;
  hooks?: boolean;
  session?: boolean;
}
interface Script {
  SITUATIONS: Situation[];
  Recorder: new (options: object) => { look(): void };
  startTimeHelper(program?: string): {
    ask(pid: number, timeoutMs?: number): Promise<string | null>;
    stop(): void;
  };
  chosen(argv: string[]): {
    part?: string;
    situations?: Situation[];
    wrong?: string;
  };
  problemsOfRecording(text: string, name: string): unknown[];
}
let script: Script;
beforeAll(async () => {
  script = (await import(pathToFileURL(SCRIPT).href)) as Script;
});

/** In every value and key that must stay where it is. */
const MARK = 'zebra';

let dir: string;
let home: string;
let config: string;
const running = new Set<ChildProcess>();

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-guide-'));
  home = path.join(dir, `${MARK}-home`);
  config = path.join(home, '.claude');
  fs.mkdirSync(path.join(config, 'sessions'), { recursive: true });
  fs.mkdirSync(path.join(home, 'client'));
});
afterEach(async () => {
  for (const child of running) await ended(child);
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10 });
});

function started(args: string[], options: object = {}) {
  const child = spawn(process.execPath, args, {
    stdio: ['pipe', 'pipe', 'pipe'],
    ...options,
  });
  running.add(child);
  child.on('exit', () => running.delete(child));
  return child;
}
async function ended(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const gone = new Promise((resolve) => child.on('exit', resolve));
  child.kill('SIGKILL');
  await gone;
}
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The script with the keys of a person. */
class Run {
  readonly child: ChildProcess;
  text = '';
  #read = 0;
  readonly #closed: Promise<unknown>;
  readonly opened = path.join(dir, 'opened.txt');

  constructor(args: string[] = [], patch = '') {
    // Notes each file that is opened, whatever opens it.
    const spy = path.join(dir, 'spy.mjs');
    fs.writeFileSync(
      spy,
      `import fs from 'node:fs';
       import { syncBuiltinESMExports } from 'node:module';
       const append = fs.appendFileSync;
       for (const name of ['openSync', 'open', 'readFileSync', 'readFile', 'createReadStream', 'copyFileSync', 'copyFile']) {
         const real = fs[name];
         fs[name] = (...args) => {
           if (typeof args[0] === 'string' && !args[0].endsWith('opened.txt')) {
             fs[name] = real;
             append(${JSON.stringify(this.opened)}, args[0] + '\\n');
             fs[name] = spy;
           }
           return real(...args);
         };
         const spy = fs[name];
       }
       ${patch}
       syncBuiltinESMExports();`
    );
    this.child = started(
      ['--import', pathToFileURL(spy).href, SCRIPT, ...args],
      {
        cwd: dir,
        env: {
          ...process.env,
          HOME: home,
          USERPROFILE: home,
          CLAUDE_CONFIG_DIR: config,
        },
      }
    );
    this.#closed = new Promise((resolve) => this.child.on('close', resolve));
    for (const stream of [this.child.stdout!, this.child.stderr!])
      stream.on('data', (d: Buffer) => (this.text += d.toString('utf8')));
  }

  /** Waits for a text that was not there at the last call, and gives what is new. */
  async see(text: string, seconds = 20) {
    for (let i = 0; i < seconds * 50; i++) {
      const at = this.text.indexOf(text, this.#read);
      if (at >= 0) {
        const read = this.text.slice(this.#read, at + text.length);
        this.#read = at + text.length;
        return read;
      }
      await wait(20);
    }
    throw new Error(
      `'${text}' did not come. The last text:\n${this.text.slice(-1500)}`
    );
  }
  press(line = '') {
    this.child.stdin!.write(`${line}\n`);
  }
  /** With all that it said: its last words can come after its end. */
  async exit() {
    await this.#closed;
    return this.child.exitCode;
  }
  get file() {
    return path.join(
      home,
      'm-control-recording',
      'claude-code-sessions-1.jsonl'
    );
  }
  /** Its whole lines: one can be on its way. */
  get recording(): Line[] {
    return fs
      .readFileSync(this.file, 'utf8')
      .split('\n')
      .slice(0, -1)
      .map((l) => JSON.parse(l) as Line);
  }
  /** Waits for a line of the recording. A computer that is busy can need seconds for it. */
  async records(what: string, is: (line: Line) => boolean, count = 1) {
    for (let i = 0; i < 20 * 50; i++) {
      if (this.recording.filter(is).length >= count) return;
      await wait(20);
    }
    throw new Error(
      `The recording never had ${what}:\n${this.text.slice(-1500)}`
    );
  }
}

/** Claude Code, as far as its files go. */
class Session {
  #child = started(['-e', 'setInterval(() => {}, 1000)']);
  readonly pid = this.#child.pid!;
  #startedAt = Date.now();
  #saidAt = 0;
  #id: string;
  #fields: Record<string, unknown>;

  constructor(
    readonly cwd: string,
    id: string
  ) {
    this.#id = id;
    this.#fields = {};
    fs.writeFileSync(this.#file(`${this.pid}.${MARK}.key`), MARK);
    this.says({ status: 'idle' });
  }
  #file = (name: string) => path.join(config, 'sessions', name);

  /** As Claude Code does it: the file is emptied, and then written. */
  says(more: Record<string, unknown>) {
    this.#fields = { ...this.#fields, ...more };
    // No two are of one moment, so that each can be told from the one before.
    this.#saidAt = Math.max(Date.now(), this.#saidAt + 1);
    fs.writeFileSync(
      this.#file(`${this.pid}.json`),
      JSON.stringify({
        pid: this.pid,
        sessionId: this.#id,
        cwd: this.cwd,
        startedAt: this.#startedAt,
        procStart: '1234',
        kind: 'interactive',
        entrypoint: 'cli',
        version: '2.1.358',
        name: MARK,
        peerToken: `${MARK}-credential`,
        statusUpdatedAt: this.#saidAt,
        ...this.#fields,
      })
    );
  }
  /** Whether this line is about what it said last. A recording has only distances in time. */
  isIn = ({ fields }: Line) =>
    Number(fields?.statusUpdatedAt) - Number(fields?.startedAt) ===
    this.#saidAt - this.#startedAt;
  logs(...lines: object[]) {
    const folder = path.join(config, 'projects', `-${MARK}-play`);
    fs.mkdirSync(folder, { recursive: true });
    fs.appendFileSync(
      path.join(folder, `${this.#id}.jsonl`),
      lines.map((l) => `${JSON.stringify(l)}\n`).join('')
    );
  }
  newChat(id: string) {
    this.#id = id;
    this.says({});
  }
  removeFile() {
    fs.rmSync(this.#file(`${this.pid}.json`));
    fs.rmSync(this.#file(`${this.pid}.${MARK}.key`));
  }
  async end(file: 'removed' | 'left') {
    if (file === 'removed') this.removeFile();
    await ended(this.#child);
  }
}
/** A program runs, and on Windows PowerShell has said since when. */
const isStart = ({ alive, start }: Line) =>
  alive === true && (!windows || start !== null);

describe('the guide', () => {
  it('leads through every step in a terminal, and writes the recording', async () => {
    const run = new Run();
    const play = path.join(home, 'm-control-recording', 'play-1');
    const logs = path.join(config, 'projects', `-${MARK}-play`);
    fs.mkdirSync(logs, { recursive: true });
    fs.writeFileSync(
      path.join(logs, 'second-session.jsonl'),
      `{"${MARK}":1}\n`
    );
    await run.see('Step 1 of 19', 90);
    const elsewhere = new Session(
      path.join(home, 'client'),
      `${MARK}-elsewhere`
    );
    let mine: Session | undefined;

    /** What happens in Claude Code in each step. */
    const turn = async (s: Session, ...states: string[]) => {
      for (const status of states) {
        s.says({
          status,
          waitingFor: status === 'waiting' ? 'permission prompt' : undefined,
        });
        elsewhere.says({ status, [`${MARK}${status}`]: 1 });
        // The next one would replace it, and one that nobody has seen is missing in the step.
        await run.records(`'${status}'`, s.isIn);
      }
      s.logs(
        { type: 'user', message: { content: `${MARK} prompt` } },
        { type: 'assistant', message: { stop_reason: 'end_turn' } }
      );
      elsewhere.logs({ type: MARK });
    };
    const pids: number[] = [];
    const start = (id: string) => {
      mine = new Session(play, `${id}-session`);
      pids.push(mine.pid);
      return mine;
    };
    const end = async (file: 'removed' | 'left') => {
      // Nobody can tell the start time of a program that has ended, and PowerShell can be slow.
      await run.records('when it was started', isStart, pids.length);
      await mine!.end(file);
    };
    const acts: Record<string, () => Promise<void>> = {
      'new-session': async () => {
        start('first');
      },
      'esc-at-once': () => turn(mine!, 'idle', 'busy', 'idle'),
      'permission-given': () =>
        turn(mine!, 'busy', 'waiting', 'pondering it', 'busy', 'idle'),
      'two-requests': () => turn(mine!, 'waiting', 'waiting', 'idle'),
      'background-command': () => turn(mine!, 'busy', 'shell', 'idle'),
      'menu-in-turn': async () => {
        await turn(mine!, 'busy', 'waiting');
        await run.see('>> The answer has ended. Wait 5 seconds.');
        await turn(mine!, 'idle');
      },
      'new-chat': async () => {
        // Its log is older than the program.
        mine!.newChat('second-session');
        await run.see('>> The beginning of this chat is not in the recording.');
      },
      'normal-end': () => end('removed'),
      'failed-turn': async () => {
        const s = start('failed');
        s.logs({ type: 'assistant', isApiErrorMessage: true });
        await run.records('the failure', (l) =>
          Boolean(l.lines?.some((of) => of.isApiErrorMessage))
        );
        await end('removed');
      },
      'window-closed': async () => {
        await turn(start('closed'), 'busy');
        await end('removed');
      },
      'forced-end': async () => {
        await turn(start('forced'), 'busy');
        await run.see(windows ? 'taskkill /F /PID ' : 'kill -9 ');
        await run.see(String(mine!.pid));
        await end('left');
      },
    };

    const steps = script.SITUATIONS.filter((s) => !s.app && !s.hooks);
    for (const [i, s] of steps.entries()) {
      if (i > 0) await run.see(`Step ${i + 1} of 19`);
      const text = await run.see('[Enter] start this step');
      expect(text).toContain(s.title);
      if (i === 0)
        expect(text).toContain(
          windows
            ? 'cd $env:USERPROFILE\\m-control-recording\\play-1\n'
            : 'cd ~/m-control-recording/play-1\n'
        );
      // Nothing in it that was forgotten to fill in.
      expect(text).not.toMatch(/\{\w+\}|undefined/);
      expect(text).not.toContain('No Claude Code runs in the folder');
      run.press();
      await run.see('Recording.');
      if (s.name === 'turn') {
        // Enter came too early. Then something goes wrong, and it is played again.
        mine!.says({ status: 'busy' });
        await run.see('[Enter] I have done all of it');
        run.press();
        const missing = await run.see('[k] keep it as it is');
        expect(missing).toContain('It is not ready for you yet.');
        expect(missing).not.toContain('It never worked');
        run.press('r');
        mine!.says({ status: 'idle' });
        await run.see('[Enter] start this step');
        await run.records('the end of it', mine!.isIn);
        run.press();
        await run.see('Recording.');
      }
      await (acts[s.name] ?? (() => turn(mine!, 'busy', 'waiting', 'idle')))();
      run.press();
      await run.see('Recorded. I saw:');
    }
    await elsewhere.end('removed');

    const first = await run.see('Keep it?');
    expect(first).toContain('2 words that I do not know');
    // The longest first. Both are asked with the place where they were.
    expect(first).toContain('pondering it     (a word in the field status)');
    run.press('y');
    expect(await run.see('Keep it?')).toContain('peerToken');
    run.press('n');
    const last = await run.see(
      'Remove-Item'.slice(0, windows ? 11 : 0) || 'rm -r'
    );
    expect(await run.exit()).toBe(0);
    expect(last.match(/: recorded$/gm)).toHaveLength(19);
    expect(last).toContain('nothing is in it that should not be there');
    expect(last).toContain(
      path.join('~', 'm-control-recording', 'claude-code-sessions-1.jsonl')
    );
    expect(last).toContain('--part=apps');

    // Not a word of what was read, no folder, and nothing of the session elsewhere.
    const text = fs.readFileSync(run.file, 'utf8');
    for (const it of [text, run.text]) {
      expect(it).not.toContain(MARK);
      expect(it).not.toContain(dir);
    }
    expect(script.problemsOfRecording(text, path.basename(run.file))).toEqual(
      []
    );

    const lines = run.recording;
    expect(lines.filter((l) => l.mark === 'end').map((l) => l.missed)).toEqual(
      steps.map(() => [])
    );
    expect(lines.filter((l) => l.mark === 'redo')).toMatchObject([
      { situation: 'turn', try: 1 },
    ]);
    expect(lines.at(-1)).toMatchObject({
      words: { 'other-1': 'pondering it' },
      names: [],
      droppedOther: 1,
    });
    // The folder told of a change, and not only the timer.
    expect(lines.some((l) => l.by === 'folder')).toBe(true);
    expect(lines.some((l) => /^P\d\.x\.key$/.test(String(l.name)))).toBe(true);
    // Four programs, each with its end. Windows can give a later one the number of one that has ended, and
    // both have one name then.
    const numbers = [...new Set(pids)];
    expect(pids).toHaveLength(4);
    expect(
      lines.filter((l) => l.alive === false).map((l) => l.process)
    ).toEqual(pids.map((pid) => `P${numbers.indexOf(pid) + 1}`));
    const starts = lines.filter(isStart);
    expect(starts).toHaveLength(4);
    if (windows) {
      // Windows says itself when each was started: about when this test did it.
      for (const line of starts) {
        const { process: p, start: own } = line;
        const session = lines
          .slice(0, lines.indexOf(line))
          .reverse()
          .find((l) => l.file === `${p}.json` && l.fields)!;
        const difference =
          Number(own) / 10_000 - Number(session.fields!.startedAt);
        expect(Math.abs(difference)).toBeLessThan(5000);
      }
    }

    // Nothing but the session files and the logs of ours was opened, and no key.
    const opened = fs
      .readFileSync(run.opened, 'utf8')
      .split('\n')
      .filter((f) => f.startsWith(config));
    expect(opened.length).toBeGreaterThan(50);
    expect(
      opened.filter((f) => /key|elsewhere/.test(path.basename(f)))
    ).toEqual([]);
  }, 180_000);

  it('says how to start a session when none runs, and plays only what it was asked for', async () => {
    const run = new Run(['--only=menu,turn']);
    await run.see('Step 1 of 2', 90);
    expect(await run.see('[Enter] start this step')).toContain(
      'No Claude Code runs in the folder any more.'
    );
    run.press('s');
    await run.see('Step 2 of 2');
    run.press('what');
    await run.see('I do not know that key.');
    run.press('q');
    await run.see('Stop here?');
    run.press();
    await run.see('[Enter] start this step');
    run.press('q');
    await run.see('Stop here?');
    run.press('y');
    const end = await run.see('--only=turn,menu');
    expect(end).toContain('Stopped.');
    expect(await run.exit()).toBe(0);
    expect(run.recording.map((l) => Object.keys(l)[0])).toEqual([
      'recording',
      'at',
      'at',
      'end',
    ]);
  }, 120_000);

  it('records what the hooks say, in a config folder of its own', async () => {
    const mine = fs.readdirSync(config, { recursive: true });
    const run = new Run(['--part=hooks']);
    await run.see('Step 1 of', 90);
    const base = path.join(home, 'm-control-recording');
    const step = await run.see('[Enter] start this step');
    expect(step).toContain('CLAUDE_CONFIG_DIR');
    expect(step).toContain('config-1');
    expect(step).not.toContain('--setting-sources');
    run.press();
    await run.see('Recording.');

    // Claude Code, which reads the settings of that folder.
    config = path.join(base, 'config-1');
    fs.mkdirSync(path.join(config, 'sessions'));
    const claude = new Session(path.join(base, 'play-1'), 'aaaaaaaa-1111');
    await run.records('the session', isStart);
    const settings = JSON.parse(
      fs.readFileSync(path.join(config, 'settings.json'), 'utf8')
    );
    expect(Object.keys(settings)).toEqual(['hooks']);
    /** Runs the handler of an event, with a marked text in every value. */
    const fires = async (event: string, more: object = {}) => {
      const [{ hooks }] = settings.hooks[event];
      const child = started(hooks[0].args, { cwd: home });
      let said = '';
      for (const stream of [child.stdout!, child.stderr!])
        stream.on('data', (d: Buffer) => (said += d));
      child.stdin!.end(
        JSON.stringify({
          session_id: 'aaaaaaaa-1111',
          hook_event_name: event,
          cwd: `/work/${MARK}`,
          prompt: MARK,
          message: MARK,
          [`/home/${MARK}`]: MARK,
          ...more,
        })
      );
      expect(await new Promise((done) => child.on('close', done))).toBe(0);
      expect(said).toBe('');
    };
    await fires('PermissionRequest', { tool_input: { command: MARK } });
    await fires('Notification', { notification_type: 'permission_prompt' });
    await fires('Stop', { hook_event_name: `${MARK} has stopped` });
    await fires('Stop', { session_id: 'zzzzzzzz-9999' });
    await run.records('both events', (l) => l.hook !== undefined, 2);
    await claude.end('removed');
    run.press('q');
    await run.see('Stop here?');
    run.press('y');
    // The names that it does not know: that of the prompt, and one from the session file.
    for (const name of ['peerToken', 'prompt']) {
      await run.see(name);
      await run.see('Keep it?');
      run.press('n');
    }
    expect(await run.exit()).toBe(0);

    const { recording } = run;
    expect(recording.filter((l) => l.hook)).toMatchObject([
      {
        hook: 'PermissionRequest',
        session: 'S1',
        payload: [
          'cwd',
          'hook_event_name',
          'message',
          'session_id',
          'tool_input',
        ],
      },
      { hook: 'Notification', session: 'S1', type: 'permission_prompt' },
    ]);
    expect(run.text + JSON.stringify(recording)).not.toContain(MARK);
    expect(
      script.problemsOfRecording(
        fs.readFileSync(run.file, 'utf8'),
        path.basename(run.file)
      )
    ).toEqual([]);
    // No raw payload is in a file, and the folder of the user is as it was.
    const written = fs
      .readdirSync(base, { recursive: true, encoding: 'utf8' })
      .filter((file) => fs.statSync(path.join(base, file)).isFile())
      .map((file) => fs.readFileSync(path.join(base, file), 'utf8'));
    expect(written.join()).not.toContain(`/work/${MARK}`);
    const user = path.join(home, '.claude');
    expect(fs.readdirSync(user, { recursive: true })).toEqual(mine);
  }, 120_000);

  it('keeps what it has when the window is closed in the middle of a step', async () => {
    const run = new Run(['--only=turn']);
    await run.see('[Enter] start this step', 90);
    run.press();
    await run.see('Recording.');
    if (windows) run.child.stdin!.end();
    else run.child.kill('SIGHUP');
    await run.exit();
    expect(run.text).toContain('m-control-recording');
    expect(run.recording.at(-1)).toMatchObject({ end: true });
    expect(run.text).not.toContain(MARK);
  }, 120_000);

  it.each([
    [
      'a disk that is full',
      `let n = 0; const write = fs.writeSync;
       fs.writeSync = (...args) => {
         if (typeof args[1] === 'string' && args[1].startsWith('{') && ++n > 1)
           throw Object.assign(new Error('ENOSPC ${MARK}'), { code: 'ENOSPC' });
         return write(...args);
       };`,
      'I cannot write the recording any more (ENOSPC). Is the disk full?',
      'its last line is missing',
    ],
    [
      'a fault of its own',
      `setTimeout(() => { throw new TypeError('${MARK}'); }, 1);
       const real = setTimeout;
       globalThis.setInterval = () => real(() => { throw new TypeError('${MARK}'); }, 1500);`.replace(
        /^.*\n/,
        ''
      ),
      'Something in this script went wrong (UNKNOWN',
      'is safe: ',
    ],
  ])(
    'tells of %s without a word of the error',
    async (_, patch, says, file) => {
      const run = new Run(['--only=turn'], patch);
      await run.see('[Enter] start this step', 90);
      run.press();
      await run.see(says);
      expect(await run.exit()).toBe(1);
      expect(run.text).toContain(file);
      expect(run.text).not.toContain(MARK);
      expect(run.recording[0]).toMatchObject({ format: 1 });
    },
    120_000
  );

  it('uses a new folder and a new file each time', async () => {
    const base = path.join(home, 'm-control-recording');
    fs.mkdirSync(path.join(base, 'play-1'), { recursive: true });
    fs.writeFileSync(path.join(base, 'claude-code-sessions-2.jsonl'), 'mine');
    fs.symlinkSync(
      path.join(home, 'client'),
      path.join(base, 'play-3'),
      'junction'
    );
    const run = new Run(['--only=turn']);
    await run.see('[Enter] start this step', 90);
    expect(run.text).toContain('play-4');
    run.child.stdin!.end();
    expect(await run.exit()).toBe(0);
    expect(fs.readdirSync(base).sort()).toEqual([
      'claude-code-sessions-2.jsonl',
      'claude-code-sessions-4.jsonl',
      'play-1',
      'play-3',
      'play-4',
    ]);
    expect(
      fs.readFileSync(path.join(base, 'claude-code-sessions-2.jsonl'), 'utf8')
    ).toBe('mine');
  }, 120_000);

  it('ends with its usage for a wrong argument, and leaves nothing behind', async () => {
    const run = new Run(['--part=nothing']);
    expect(await run.exit()).toBe(2);
    expect(run.text).toContain('Usage:');
    expect(fs.existsSync(path.join(home, 'm-control-recording'))).toBe(false);
  });
});

describe('the parts', () => {
  const names = (...argv: string[]) =>
    script.chosen(argv).situations?.map((s) => s.name);
  it('are the 19 of the terminal, the two apps and the nine for B-109', () => {
    expect(names()).toHaveLength(19);
    expect(names('--part=terminal')).toEqual(names());
    expect(names('--part=apps')).toEqual(['desktop-app', 'vscode']);
    expect(names('--part=short')).toHaveLength(9);
    expect(names('--part=hooks')).toEqual(
      expect.arrayContaining(['permission-given', 'no-person', 'auto-mode'])
    );
    expect(names('--part=hooks')).toHaveLength(14);
    expect(new Set(script.SITUATIONS.map((s) => s.name)).size).toBe(25);
  });
  it('are nothing for a name that is none', () => {
    for (const wrong of [
      '--only=x',
      '--only=turn,x',
      '--part=x',
      'turn',
      '--x',
    ])
      expect(script.chosen([wrong]).wrong, wrong).toContain('Usage');
    expect(script.chosen(['--part=apps', '--only=turn']).wrong).toContain(
      'Usage'
    );
  });
});

describe.runIf(windows)('on Windows', () => {
  it.each(['powershell.exe', 'pwsh.exe'])(
    'the start time of a program comes from %s',
    async (program) => {
      const before = Date.now();
      const child = started(['-e', 'setInterval(() => {}, 1000)']);
      await new Promise((resolve) => child.on('spawn', resolve));
      const after = Date.now();
      const helper = script.startTimeHelper(program);
      try {
        const start = await helper.ask(child.pid!, 60_000);
        expect(start).toMatch(/^\d{18}$/);
        const ms = Number(
          (BigInt(start!) - 116_444_736_000_000_000n) / 10_000n
        );
        // The clock of the kernel ticks every 16 ms.
        expect(ms).toBeGreaterThanOrEqual(before - 50);
        expect(ms).toBeLessThanOrEqual(after + 50);
        expect(await helper.ask(child.pid!)).toBe(start);
        await ended(child);
        // Windows can have given its number to another program already.
        expect(await helper.ask(child.pid!)).not.toBe(start);
        expect(await helper.ask(2 ** 30)).toBeNull();
        expect(await helper.ask(process.pid)).toMatch(/^\d{18}$/);
      } finally {
        helper.stop();
      }
      expect(await helper.ask(process.pid)).toBeNull();
    },
    90_000
  );

  it('a file that another program holds open is locked, and comes later', async () => {
    const file = path.join(config, 'sessions', '4242.json');
    const play = path.join(home, 'play-1');
    fs.mkdirSync(play);
    let text = '';
    const recorder = new script.Recorder({
      config,
      play,
      write: (t: string) => (text += t),
      alive: () => true,
    });
    const last = () => JSON.parse(text.trim().split('\n').at(-1)!) as Line;
    // With a small letter for the drive, as VS Code writes it.
    const cwd = play[0].toLowerCase() + play.slice(1).toUpperCase();
    fs.writeFileSync(file, JSON.stringify({ pid: 4242, cwd }));
    recorder.look();
    expect(text).toContain('"cwd":"D1"');

    const holder = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        "$f = [IO.File]::Open($env:HELD, 'Open', 'Read', 'None'); [Console]::Out.WriteLine('held'); [Console]::In.ReadLine(); $f.Close()",
      ],
      { env: { ...process.env, HELD: file }, stdio: ['pipe', 'pipe', 'ignore'] }
    );
    running.add(holder);
    const gone = new Promise((resolve) => holder.on('exit', resolve));
    await new Promise((resolve) => holder.stdout.once('data', resolve));
    recorder.look();
    expect(last()).toMatchObject({ file: 'P1.json', seen: 'locked' });
    holder.stdin.end('\n');
    await gone;
    running.delete(holder);
    recorder.look();
    expect(last()).toMatchObject({ file: 'P1.json', seen: 'changed' });
  }, 90_000);
});

describe.runIf(!windows)('without PowerShell', () => {
  it('there is no start time, and no error', async () => {
    const helper = script.startTimeHelper('no-such-program');
    expect(await helper.ask(1, 5000)).toBeNull();
    helper.stop();
  });
});
