import nodeFs from 'fs';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

/**
 * scripts/record-claude-sessions.mjs: what gets into a recording and, above all, what does
 * not. The folder of Claude Code is a temporary one, and the test says what the time is.
 * test/record-claude-sessions.int.test.ts drives the guide.
 */

type Line = Record<string, unknown> & {
  at?: number;
  fields?: Record<string, unknown>;
};
interface Question {
  text: string;
  about: string;
  keep: () => void;
}
interface Recorder {
  begin(part: string, everyMs: number): void;
  mark(mark: string, name: string, attempt: number, more?: object): void;
  folder(event: string, name: string | null): void;
  look(): void;
  hook(said: {
    event: string;
    session: string;
    kind: string | null;
    names: string[];
  }): void;
  questions(names: string[]): { ask: Question[]; notAsked: number };
  end(): void;
  readonly running: number[];
}
interface Script {
  Recorder: new (options: object) => Recorder;
  DROPPED: Record<'file' | 'log' | 'message', string[]>;
  placeOf(
    play: string,
    options?: { platform?: string; realpath?: (s: string) => string }
  ): (cwd: unknown) => string | undefined;
  problemsOf(line: unknown): string[];
  problemsOfRecording(
    text: string,
    name: string
  ): Array<{ line: number; what: string }>;
  describeError(err: unknown): { code: string; line?: number };
}
let script: Script;
beforeAll(async () => {
  const file = path.resolve(
    __dirname,
    '..',
    'scripts',
    'record-claude-sessions.mjs'
  );
  script = (await import(pathToFileURL(file).href)) as Script;
});

const T0 = Date.UTC(2026, 11, 31, 9, 0, 0);
const FILETIME_1970 = 116_444_736_000_000_000n;
const filetime = (ms: number, more = 0n) =>
  String(BigInt(ms) * 10_000n + FILETIME_1970 + more);

/** A folder of Claude Code, a `play`, a clock, and the programs that run. */
class World {
  readonly dir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-'));
  readonly play = path.join(this.dir, 'play-1');
  readonly elsewhere = path.join(this.dir, 'secret-client');
  readonly sessions = path.join(this.dir, 'config', 'sessions');
  readonly projects = path.join(this.dir, 'config', 'projects');
  now = T0;
  alive = new Set<number>();
  starts = new Map<number, string>();
  /** When each log was made, by the clock of the test. */
  born = new Map<string, number>();
  text = '';
  readonly recorder: Recorder;

  constructor() {
    for (const d of [
      this.play,
      this.elsewhere,
      this.sessions,
      path.join(this.projects, 'one'),
      path.join(this.projects, 'other'),
    ])
      fs.mkdirSync(d, { recursive: true });
    this.recorder = new script.Recorder({
      config: path.join(this.dir, 'config'),
      play: this.play,
      write: (t: string) => (this.text += t),
      now: () => this.now,
      alive: (pid: number) => this.alive.has(pid),
      startOf: async (pid: number) => this.starts.get(pid) ?? null,
      bornAt: (file: string) => this.born.get(file) ?? 0,
    });
    this.recorder.begin('terminal', 250);
  }

  file = (name: string | number) =>
    path.join(this.sessions, typeof name === 'number' ? `${name}.json` : name);

  write(name: string | number, content: unknown) {
    fs.writeFileSync(
      this.file(name),
      typeof content === 'string' ? content : JSON.stringify(content)
    );
  }

  log(folder: string, file: string, ...lines: unknown[]) {
    const target = path.join(this.projects, folder, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (!this.born.has(target)) this.born.set(target, this.now);
    fs.appendFileSync(
      target,
      lines
        .map((l) => `${typeof l === 'string' ? l : JSON.stringify(l)}\n`)
        .join('')
    );
  }

  /** Some time goes by, the timer looks, and the start times come. */
  async after(ms: number) {
    this.now += ms;
    this.recorder.look();
    await new Promise((resolve) => setImmediate(resolve));
  }

  get lines(): Line[] {
    return this.text
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Line);
  }
}

let worlds: World[] = [];
function world() {
  const w = new World();
  worlds.push(w);
  return w;
}
beforeEach(() => {
  worlds = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  for (const w of worlds)
    fs.rmSync(w.dir, { recursive: true, force: true, maxRetries: 5 });
});

const ID = '11111111-1111-4111-8111-111111111111';
const session = (w: World, more: object = {}) => ({
  pid: 4242,
  sessionId: ID,
  cwd: w.play,
  startedAt: T0 + 10,
  procStart: filetime(T0 - 1840),
  version: '2.1.358',
  kind: 'interactive',
  entrypoint: 'cli',
  status: 'idle',
  statusUpdatedAt: T0 + 20,
  ...more,
});

/** Our session, with one running program. */
async function started(more: object = {}) {
  const w = world();
  w.alive.add(4242);
  w.starts.set(4242, filetime(T0 - 1840));
  w.write(4242, session(w, more));
  await w.after(100);
  return w;
}

describe('a session of the empty folder', () => {
  it('is a line of stand-ins, distances in time and words of the list', async () => {
    const w = await started({ status: 'busy' });
    expect(w.lines).toEqual([
      {
        recording: 'claude-code-sessions',
        format: 1,
        os:
          { win32: 'windows', darwin: 'macos' }[process.platform as string] ??
          'linux',
        everyMs: 250,
        part: 'terminal',
        startTimes: true,
        madeUp: [],
      },
      {
        at: 100,
        file: 'P1.json',
        by: 'timer',
        seen: 'appeared',
        fields: {
          pid: 'P1',
          sessionId: 'S1',
          cwd: 'D1',
          version: '2.1.358',
          kind: 'interactive',
          entrypoint: 'cli',
          status: 'busy',
          statusUpdatedAt: 20,
          startedAt: 10,
          procStart: '-18400000',
        },
      },
      { at: 100, process: 'P1', alive: true, start: '-18400000' },
    ]);
  });

  it('keeps the distance of two start times to the last digit', async () => {
    const w = world();
    w.alive.add(4242);
    w.starts.set(4242, filetime(T0, 7n));
    w.write(4242, session(w, { procStart: filetime(T0, 6n) }));
    await w.after(0);
    expect(w.lines[1].fields!.procStart).toBe('6');
    expect(w.lines[2].start).toBe('7');
  });

  it('is written again only after a change', async () => {
    const w = await started();
    const before = w.lines.length;
    await w.after(250);
    await w.after(250);
    expect(w.lines).toHaveLength(before);
    w.write(
      4242,
      session(w, { status: 'waiting', waitingFor: 'input needed' })
    );
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({
      seen: 'changed',
      fields: { status: 'waiting', waitingFor: 'input needed' },
    });
  });

  it.each([
    ['', 'empty'],
    ['{"pid":4242,"cwd":"/ho', 'not-json'],
    ['[1]', 'not-an-object'],
    [`{"a":"${'x'.repeat(70_000)}"}`, 'too-long'],
  ])('says what it found instead of an object: %#', async (text, seen) => {
    const w = await started();
    w.write(4242, text);
    await w.after(250);
    expect(w.lines.at(-1)).toEqual({
      at: 350,
      file: 'P1.json',
      by: 'timer',
      seen,
    });
    w.write(4242, session(w));
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({ seen: 'changed' });
  });

  it('says that a file is locked, and goes on', async () => {
    const w = await started();
    const open = nodeFs.openSync;
    const spy = vi.spyOn(nodeFs, 'openSync').mockImplementation((...args) => {
      if (String(args[0]).endsWith('4242.json'))
        throw Object.assign(new Error(`EBUSY: ${args[0]}`), { code: 'EBUSY' });
      return open(...args);
    });
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({ file: 'P1.json', seen: 'locked' });
    spy.mockRestore();
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({ seen: 'changed' });
  });

  it('says only the kind of a value that is of another one', async () => {
    const w = await started({
      status: 7,
      waitingFor: ['x'],
      version: 'my own',
      startedAt: 'today',
      updatedAt: 4,
      procStart: 12,
      sessionId: null,
      pid: '4242',
    });
    expect(w.lines[1].fields).toMatchObject({
      status: { wrongKind: 'number' },
      waitingFor: { wrongKind: 'array' },
      version: { wrongKind: 'string' },
      startedAt: { wrongKind: 'string' },
      updatedAt: { wrongKind: 'far' },
      procStart: { wrongKind: 'number' },
      sessionId: { wrongKind: 'null' },
      pid: { wrongKind: 'string' },
    });
  });

  it('gives a start time in another format a stand-in', async () => {
    const w = await started({ procStart: '88123' });
    w.write(4242, session(w, { procStart: '88123', status: 'busy' }));
    await w.after(250);
    w.write(4242, session(w, { procStart: '88124' }));
    await w.after(250);
    expect(
      w.lines.filter((l) => l.fields).map((l) => l.fields!.procStart)
    ).toEqual(['T1', 'T1', 'T2']);
  });

  it('has a new stand-in for a new chat in the same program', async () => {
    const w = await started();
    w.write(4242, session(w, { sessionId: 'another-session-id' }));
    await w.after(250);
    expect(w.lines.at(-1)!.fields).toMatchObject({
      pid: 'P1',
      sessionId: 'S2',
    });
  });

  it('ends with its program, and a program with its number is not ours', async () => {
    const w = await started();
    w.alive.delete(4242);
    await w.after(1000);
    expect(w.lines.at(-1)).toEqual({
      at: 1100,
      process: 'P1',
      alive: false,
      start: null,
    });
    const before = w.text;
    w.alive.add(4242);
    await w.after(1000);
    expect(w.text).toBe(before);
  });

  it('ends when another program has its number', async () => {
    const w = await started();
    w.starts.set(4242, filetime(T0 + 900));
    await w.after(1000);
    expect(w.lines.at(-1)).toMatchObject({ process: 'P1', alive: false });
    expect(w.text).not.toContain(filetime(T0 + 900));
    expect(w.recorder.running).toEqual([]);
  });
});

describe('what the folder reports', () => {
  it('has the shape of a name, and the file is read at once', async () => {
    const w = await started();
    w.write(4242, session(w, { status: 'busy' }));
    w.now += 7;
    w.recorder.folder('rename', '4242.0a1b2c3d.key.tmp.77aa');
    w.recorder.folder('change', '4242.json');
    expect(w.lines.slice(-3)).toMatchObject([
      { at: 107, folder: 'rename', name: 'P1.x.key.tmp.x' },
      { at: 107, folder: 'change', name: 'P1.json' },
      { at: 107, file: 'P1.json', by: 'folder', fields: { status: 'busy' } },
    ]);
  });

  it('is nothing for a name without a PID, or without a name', async () => {
    const w = await started();
    const before = w.text;
    w.recorder.folder('rename', 'sessions');
    w.recorder.folder('rename', 'x4242.json');
    w.recorder.folder('rename', null);
    expect(w.text).toBe(before);
  });
});

describe('only the sessions of the empty folder', () => {
  /** Everything that a session can do, with `next` between any two things. */
  async function play(w: World, next: (step: number) => void) {
    let step = 0;
    const after = async (ms: number) => {
      next(step++);
      await w.after(ms);
    };
    w.alive.add(4242);
    w.starts.set(4242, filetime(T0 - 1840));
    await after(100);
    w.recorder.mark('begin', 'new-session', 1);
    w.recorder.folder('rename', '4242.77aa.key');
    await after(900);
    w.write(4242, '');
    w.recorder.folder('rename', '4242.json');
    await after(100);
    w.write(4242, session(w));
    await after(250);
    w.log('one', `${ID}.jsonl`, { type: 'user', message: { content: 'x' } });
    w.write(4242, session(w, { status: 'busy', aNewName: 1 }));
    w.recorder.folder('change', '4242.json');
    await after(1000);
    w.write(4242, session(w, { status: 'waiting', waitingFor: 'a new word' }));
    await after(250);
    w.log('one', `${ID}/subagents/agent-a1.jsonl`, { type: 'assistant' });
    w.log('one', `${ID}.jsonl`, { type: 'a-new-type' });
    await after(250);
    w.recorder.mark('end', 'new-session', 1, { saw: ['idle'], missed: [] });
    fs.rmSync(w.file(4242));
    w.alive.delete(4242);
    await after(1000);
    await after(1000);
    for (const q of w.recorder.questions([]).ask) q.keep();
    w.recorder.end();
  }

  it('gives the same recording, byte for byte, with a session elsewhere', async () => {
    const alone = world();
    await play(alone, () => {});

    const w = world();
    const other = '99999999-9999-4999-8999-999999999999';
    const elsewhere = (more: object) => ({
      ...session(w),
      pid: 777,
      sessionId: other,
      cwd: w.elsewhere,
      ...more,
    });
    w.log('one', `${other}.jsonl`, { type: 'before' });
    await play(w, (step) => {
      // It does all of what ours does, before and after, with words and names of its own.
      w.alive.add(777);
      w.starts.set(777, filetime(T0 - 5));
      w.recorder.folder('rename', '777.88bb.key');
      if (step % 3 === 0) w.write(777, elsewhere({ status: `word-${step}` }));
      if (step % 3 === 1) w.write(777, elsewhere({ [`name${step}`]: step }));
      if (step % 3 === 2) w.write(777, '{"half');
      w.recorder.folder('change', '777.json');
      w.log('one', `${other}.jsonl`, {
        type: `type-${step}`,
        [`log${step}`]: 1,
      });
      w.log('one', `${other}/subagents/agent-b${step}.jsonl`, { type: 'user' });
      // One that never says where it is, and one that ends.
      w.alive.add(778);
      w.write(778, { pid: 778, status: 'busy' });
      w.recorder.folder('rename', '778.json');
      if (step === 5) {
        fs.rmSync(w.file(777));
        w.alive.delete(777);
        w.recorder.folder('rename', '777.json');
      }
      // A file that cannot be read.
      fs.mkdirSync(w.file(779), { recursive: true });
      w.recorder.folder('rename', '779.json');
    });

    expect(alone.text).toContain('a new word');
    expect(alone.text).toContain('S1/A1');
    expect(w.text).toBe(alone.text);
    expect(script.problemsOfRecording(alone.text, 'x.jsonl')).toEqual([]);
  });

  it('tells what it held back once the session is ours, with its own time', async () => {
    const w = world();
    w.alive.add(4242);
    w.now += 5;
    w.recorder.folder('rename', '4242.77aa.key');
    await w.after(23_000);
    expect(w.lines).toHaveLength(1);
    w.write(4242, session(w));
    await w.after(250);
    expect(w.lines[1]).toEqual({
      at: 5,
      folder: 'rename',
      name: 'P1.x.key',
    });
  });

  it('forgets what it held about a program that has ended', async () => {
    const w = world();
    w.alive.add(4242);
    w.recorder.folder('rename', '4242.77aa.key');
    await w.after(100);
    // It never said where it was. Later ours gets the number.
    w.alive.delete(4242);
    await w.after(1000);
    w.alive.add(4242);
    w.write(4242, session(w));
    await w.after(1000);
    expect(w.lines.filter((l) => l.folder)).toEqual([]);
    expect(w.lines[1]).toMatchObject({ file: 'P1.json', at: 2100 });
  });

  it('is not fooled by a session elsewhere that gets the number of ours', async () => {
    const w = await started();
    fs.rmSync(w.file(4242));
    w.alive.delete(4242);
    await w.after(1000);
    w.recorder.mark('end', 'normal-end', 1);
    const before = w.text;
    w.alive.add(4242);
    w.recorder.folder('rename', '4242.99.key');
    w.write(4242, session(w, { cwd: w.elsewhere }));
    w.recorder.folder('rename', '4242.json');
    await w.after(1000);
    expect(w.text).toBe(before);
  });

  it('does not write when the file that a forced end left is removed', async () => {
    const w = await started({ status: 'busy' });
    w.alive.delete(4242);
    await w.after(1000);
    w.recorder.mark('end', 'forced-end', 1);
    const before = w.text;
    await w.after(1000);
    // The next Claude Code does that, wherever it starts.
    fs.rmSync(w.file(4242));
    w.recorder.folder('rename', '4242.json');
    await w.after(1000);
    expect(w.text).toBe(before);
  });

  it('is not fooled before the mark either, once the program is seen to be gone', async () => {
    const w = await started({ status: 'busy' });
    w.alive.delete(4242);
    await w.after(1000);
    expect(w.lines.at(-1)).toMatchObject({ process: 'P1', alive: false });
    const before = w.text;
    // The file that a forced end left goes away, and another program has the number.
    fs.rmSync(w.file(4242));
    w.recorder.folder('rename', '4242.json');
    w.alive.add(4242);
    w.recorder.folder('rename', '4242.99.key');
    w.write(4242, '{"half');
    w.recorder.folder('rename', '4242.json');
    await w.after(1000);
    w.write(4242, session(w, { cwd: w.elsewhere }));
    await w.after(1000);
    fs.rmSync(w.file(4242));
    await w.after(1000);
    expect(w.text).toBe(before);
    // Only a whole file that names our folder makes it ours again.
    w.write(4242, session(w, { sessionId: 'another-session-id' }));
    await w.after(1000);
    expect(w.lines.filter((l) => l.at! > 5000)).toMatchObject([
      { file: 'P1.json', fields: { sessionId: 'S2' } },
      { process: 'P1', alive: true },
    ]);
  });

  it.each([
    ['with the file', 0],
    ['before the next look', 200],
    ['before anybody could see that it ended', -1],
  ])('is not fooled when the program goes %s', async (_, ms) => {
    const w = await started();
    const before = w.lines.length;
    fs.rmSync(w.file(4242));
    if (ms === 0) w.alive.delete(4242);
    w.recorder.folder('rename', '4242.json');
    if (ms > 0) {
      w.alive.delete(4242);
      await w.after(ms);
    }
    const ended = w.lines.length;
    // The same number, less than a second later, and a file that does not say where yet.
    w.alive.add(4242);
    w.starts.set(4242, filetime(T0 + 300));
    w.recorder.folder('rename', '4242.99.key');
    w.write(4242, '{"half');
    w.recorder.folder('rename', '4242.json');
    w.write(4242, { pid: 4242, status: 'secret', sessionId: 'somebody-else' });
    w.log('other', 'somebody-else.jsonl', { type: 'secret' });
    await w.after(250);
    w.write(4242, session(w, { cwd: w.elsewhere }));
    await w.after(1000);
    await w.after(1000);
    if (ms >= 0) expect(w.lines).toHaveLength(ended);
    expect(w.lines.slice(before)).toMatchObject([
      { folder: 'rename', name: 'P1.json' },
      { file: 'P1.json', seen: 'missing' },
      ...(ms < 0 ? [] : [{ process: 'P1', alive: false }]),
    ]);
    expect(w.recorder.questions([]).ask).toEqual([]);
  });

  it('sees within a quarter of a second that a program ended and left its file', async () => {
    const w = await started();
    await w.after(1000);
    w.alive.delete(4242);
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({ process: 'P1', alive: false });
  });

  it('is not fooled by the file of the program that replaced ours', async () => {
    const w = await started();
    const before = w.lines.length;
    // Windows says that it is another one, and meanwhile that one was busy.
    vi.spyOn(w.starts, 'get').mockImplementation(() => {
      fs.rmSync(w.file(4242), { force: true });
      w.log('one', `${ID}.jsonl`, { type: 'user' });
      return filetime(T0 + 900);
    });
    await w.after(1000);
    await w.after(1000);
    w.recorder.folder('rename', '4242.json');
    expect(w.lines.slice(before)).toMatchObject([
      { process: 'P1', alive: false },
    ]);
  });

  it('still has the end of ours when its file goes away with it', async () => {
    const w = await started();
    // Between the look at the file and the one at the program.
    const alive = w.alive.has.bind(w.alive);
    vi.spyOn(w.alive, 'has').mockImplementation((pid) => {
      if (w.now >= T0 + 1100) {
        fs.rmSync(w.file(4242), { force: true });
        w.log('one', `${ID}.jsonl`, { type: 'last-prompt' });
        return false;
      }
      return alive(pid);
    });
    await w.after(1000);
    expect(w.lines.slice(-3)).toMatchObject([
      { file: 'P1.json', seen: 'missing' },
      { log: 'S1', lines: [{ type: 'last-prompt' }] },
      { process: 'P1', alive: false },
    ]);
  });

  it('writes nothing of the logs while a session is elsewhere', async () => {
    const w = await started();
    const helper = `${ID}/subagents/agent-a1.jsonl`;
    const logs = () =>
      w.lines.filter((l) => l.log).map((l) => [l.log, l.lines]);
    w.log('one', `${ID}.jsonl`, { type: 'user' });
    w.log('one', helper, { type: 'user' });
    await w.after(1000);
    const here = logs();
    expect(here).toHaveLength(2);
    w.write(4242, session(w, { cwd: w.elsewhere }));
    w.log('one', `${ID}.jsonl`, { type: 'system' });
    await w.after(1000);
    expect(w.recorder.running).toEqual([]);
    w.log('one', helper, { type: 'system' });
    w.log('one', `${ID}/subagents/agent-a2.jsonl`, { type: 'system' });
    await w.after(1000);
    expect(logs()).toEqual(here);
    // And back. The line that was begun elsewhere is not ours either.
    fs.appendFileSync(
      path.join(w.projects, 'one', `${ID}.jsonl`),
      '{"type":"sys'
    );
    w.write(4242, session(w));
    await w.after(1000);
    fs.appendFileSync(
      path.join(w.projects, 'one', `${ID}.jsonl`),
      'tem"}\n{"type":"assistant"}\n'
    );
    w.log('one', helper, { type: 'assistant' });
    w.log('one', `${ID}/subagents/agent-a3.jsonl`, { type: 'attachment' });
    await w.after(1000);
    expect(logs().slice(2)).toEqual([
      // It says that something is missing before.
      ['S1', undefined],
      ['S1/A1', undefined],
      ['S1/A2', undefined],
      ['S1', [{ type: 'assistant' }]],
      ['S1/A1', [{ type: 'assistant' }]],
      ['S1/A3', [{ type: 'attachment' }]],
    ]);
  });

  it('does not write what a session did before it came', async () => {
    const w = world();
    w.alive.add(4242);
    w.write(4242, session(w, { cwd: w.elsewhere }));
    w.log('other', `${ID}.jsonl`, { type: 'user' }, { type: 'assistant' });
    await w.after(1000);
    w.write(4242, session(w));
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toEqual([
      { at: 2000, log: 'S1', fromEnd: true },
    ]);
    w.log('other', `${ID}.jsonl`, { type: 'system' });
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toMatchObject([
      { log: 'S1', fromEnd: true },
      { log: 'S1', lines: [{ type: 'system' }] },
    ]);
  });

  it('has a log from its start when it is younger than the program', async () => {
    const w = world();
    w.alive.add(4242);
    const old = 'an-old-chat-of-somebody';
    w.log('one', `${old}.jsonl`, { type: 'user' });
    w.now += 1000;
    const startedAt = w.now;
    // The log is there before the first look finds the session, and the clock of the disk
    // is a moment behind.
    w.now -= 10;
    w.log('one', `${ID}.jsonl`, { type: 'mode' });
    w.write(4242, session(w, { startedAt }));
    await w.after(210);
    await w.after(1000);
    // Then it opens an old chat.
    w.write(4242, session(w, { startedAt, sessionId: old }));
    await w.after(1000);
    w.log('one', `${old}.jsonl`, { type: 'assistant' });
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toMatchObject([
      { log: 'S1', lines: [{ type: 'mode' }] },
      { log: 'S2', fromEnd: true },
      { log: 'S2', lines: [{ type: 'assistant' }] },
    ]);
  });

  // As the session files that were seen on Windows, and a disk that keeps no time of birth.
  it.each([
    ['no startedAt', { startedAt: undefined }, true],
    ['no time of birth', {}, false],
    ['neither', { startedAt: undefined }, false],
  ])('has a log from its start also with %s', async (_, more, hasBirth) => {
    const w = world();
    w.alive.add(4242);
    w.now += 5000;
    const timestamp = (ms: number) => new Date(w.now + ms).toISOString();
    w.log('one', `${ID}.jsonl`, { type: 'mode' });
    w.log('one', `${ID}.jsonl`, { type: 'user', timestamp: timestamp(0) });
    if (!hasBirth) w.born.clear();
    w.write(4242, session(w, { procStart: filetime(T0 + 4000), ...more }));
    await w.after(250);
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toMatchObject([
      { log: 'S1', lines: [{ type: 'mode' }, { type: 'user' }] },
    ]);
  });

  it('has all of a log that was empty at the first look', async () => {
    const w = world();
    w.alive.add(4242);
    w.log('one', `${ID}.jsonl`);
    w.now += 5000;
    w.write(4242, session(w, { startedAt: w.now }));
    await w.after(250);
    w.log('one', `${ID}.jsonl`, { type: 'mode' });
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toMatchObject([
      { log: 'S1', lines: [{ type: 'mode' }] },
    ]);
  });

  it.each([
    ['an old line', { type: 'user', timestamp: new Date(T0).toISOString() }],
    ['no time in it', { type: 'mode' }],
  ])('says that it cannot tell when a log began: %s', async (_, line) => {
    const w = world();
    w.alive.add(4242);
    w.log('one', `${ID}.jsonl`, line);
    w.born.clear();
    w.now += 5000;
    w.write(4242, session(w, { startedAt: w.now }));
    await w.after(250);
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toMatchObject([
      { log: 'S1', fromEnd: true },
    ]);
  });

  it('has the last lines of a log, and none that somebody adds later', async () => {
    const w = await started();
    w.log('one', `${ID}.jsonl`, { type: 'user' });
    w.alive.delete(4242);
    await w.after(1000);
    expect(w.text).toContain('"log":"S1"');
    const before = w.text;
    // A session elsewhere can go on with an old chat.
    w.log('one', `${ID}.jsonl`, { type: 'assistant' });
    await w.after(1000);
    expect(w.text).toBe(before);
  });

  it('does not write what a session does after it went elsewhere', async () => {
    const w = await started();
    const before = w.text;
    w.write(4242, session(w, { cwd: w.elsewhere, status: 'busy' }));
    await w.after(250);
    w.recorder.folder('change', '4242.json');
    expect(w.text).toBe(before);
  });
});

describe('where a session runs', () => {
  const win = () =>
    script.placeOf('C:\\Users\\someone\\m-control-recording\\play-1', {
      platform: 'win32',
      realpath: (s) =>
        s.toLowerCase().startsWith('x:\\link')
          ? s.replace(/^x:\\link/i, 'C:\\Users\\someone\\m-control-recording')
          : s,
    });
  it.each([
    ['C:\\Users\\someone\\m-control-recording\\play-1', 'play'],
    ['c:\\users\\SOMEONE\\m-control-recording\\play-1\\', 'play'],
    ['c:/Users/someone/m-control-recording/play-1', 'play'],
    ['C:\\Users\\someone\\m-control-recording\\play-1\\one', 'below'],
    ['X:\\link\\play-1', 'play'],
    ['C:\\Users\\someone\\m-control-recording\\play-10', undefined],
    ['C:\\Users\\someone\\m-control-recording', undefined],
    ['C:\\Users\\someone\\m-control-recording\\play-1\\..\\x', undefined],
    ['D:\\play-1', undefined],
    ['play-1', undefined],
    ['', undefined],
    [7, undefined],
  ])('on Windows: %s', (cwd, where) => {
    expect(win()(cwd)).toBe(where);
  });

  it('is not the same in another case on Linux', () => {
    const linux = script.placeOf('/x/play-1', {
      platform: 'linux',
      realpath: (s) => s,
    });
    expect(linux('/x/play-1')).toBe('play');
    expect(linux('/x/Play-1')).toBeUndefined();
  });

  it('asks the disk only about a folder that has the name of ours', () => {
    const asked: string[] = [];
    const where = script.placeOf('/x/play-1', {
      platform: 'linux',
      realpath: (s) => {
        asked.push(s);
        return s;
      },
    });
    asked.length = 0;
    where('/net/client/project');
    expect(asked).toEqual([]);
    where('/net/play-1');
    expect(asked).toEqual(['/net/play-1']);
  });
});

describe('the end of a log', () => {
  /** The shapes of these lines. */
  async function shapes(...lines: unknown[]) {
    const w = await started();
    w.log('one', `${ID}.jsonl`, ...lines);
    await w.after(1000);
    const line = w.lines.find((l) => l.log);
    expect(line).toMatchObject({ at: 1100, log: 'S1' });
    return line!.lines;
  }
  const at = new Date(T0 + 50).toISOString();

  it('has the kinds of what is in a message, and never a text', async () => {
    expect(
      await shapes(
        {
          type: 'user',
          timestamp: at,
          message: { role: 'user', content: 'Hi' },
        },
        {
          type: 'assistant',
          isSidechain: false,
          message: {
            model: 'a-model',
            stop_reason: 'tool_use',
            content: [
              { type: 'text', text: 'Yes' },
              { type: 'tool_use', name: 'Write', input: { file_path: 'x' } },
              { type: 'tool_use', name: 'mcp__client__secret', input: {} },
            ],
          },
        },
        { type: 'assistant', message: { stop_reason: null, content: [] } }
      )
    ).toEqual([
      { type: 'user', content: 'text', timestamp: 50 },
      {
        type: 'assistant',
        isSidechain: false,
        stop_reason: 'tool_use',
        content: ['text', 'tool_use', 'tool_use'],
        tools: ['Write', 'mcp'],
      },
      { type: 'assistant', content: [] },
    ]);
  });

  it('has what says how a turn ended', async () => {
    const stopped = '[Request interrupted by user for tool use]';
    expect(
      await shapes(
        {
          type: 'user',
          message: { content: [{ type: 'text', text: stopped }] },
        },
        {
          type: 'user',
          toolDenialKind: 'user-rejected',
          toolDenialByPerson: true,
          interruptedMessageId: 'msg_1',
          toolUseResult: { interrupted: true, stdout: 'x' },
          permissionDecision: {
            decision: 'accept',
            source: 'user_temporary',
            grantScope: 'once',
            reasonCode: 'x',
          },
        },
        {
          type: 'assistant',
          isApiErrorMessage: true,
          isAbortedMidStream: true,
          apiErrorType: 'not_found_error',
          message: { model: '<synthetic>', stop_reason: 'stop_sequence' },
        },
        {
          type: 'system',
          subtype: 'turn_duration',
          isMeta: false,
          pendingBackgroundAgentCount: 1,
        },
        { type: 'permission-mode', permissionMode: 'default' }
      )
    ).toEqual([
      { type: 'user', content: ['text'], bracket: stopped },
      {
        type: 'user',
        toolDenialKind: 'user-rejected',
        toolDenialByPerson: true,
        interruptedMessageId: true,
        interrupted: true,
        permissionDecision: 'accept',
        permissionSource: 'user_temporary',
        permissionScope: 'once',
      },
      {
        type: 'assistant',
        isApiErrorMessage: true,
        isAbortedMidStream: true,
        apiErrorType: 'not_found_error',
        ownModel: true,
        stop_reason: 'stop_sequence',
      },
      {
        type: 'system',
        subtype: 'turn_duration',
        isMeta: false,
        pendingBackgroundAgentCount: 1,
      },
      { type: 'permission-mode', permissionMode: 'default' },
    ]);
  });

  it('says what is no object', async () => {
    expect(await shapes('{"half', '7', '')).toEqual([
      { notJson: true },
      { notAnObject: true },
    ]);
  });

  it('waits for the rest of a line, and reads each only once', async () => {
    const w = await started();
    const file = path.join(w.projects, 'one', `${ID}.jsonl`);
    w.born.set(file, w.now);
    fs.writeFileSync(file, '{"type":"user"}\n{"type":"assis');
    await w.after(1000);
    await w.after(250);
    fs.appendFileSync(file, 'tant"}\n');
    await w.after(250);
    expect(w.lines.filter((l) => l.log).map((l) => l.lines)).toEqual([
      [{ type: 'user' }],
      [{ type: 'assistant' }],
    ]);
  });

  it('says that a line is too long, and goes on behind it', async () => {
    const w = await started();
    w.log(
      'one',
      `${ID}.jsonl`,
      { type: 'user', message: { content: 'é'.repeat(5_000_000) } },
      { type: 'assistant' }
    );
    await w.after(1000);
    expect(w.lines.at(-1)!.lines).toEqual([
      { tooLong: true },
      { type: 'assistant' },
    ]);
  });

  it('stops after 5000 lines, and says so', async () => {
    const w = await started();
    w.log('one', `${ID}.jsonl`, ...Array(5100).fill({ type: 'user' }));
    await w.after(1000);
    expect(w.lines.at(-1)).toMatchObject({ stopped: true });
    expect(w.lines.at(-1)!.lines).toHaveLength(5000);
    const before = w.text;
    w.log('one', `${ID}.jsonl`, { type: 'user' });
    await w.after(250);
    expect(w.text).toBe(before);
  });

  it('is also there for a helper, with a name of its own', async () => {
    const w = await started();
    w.log('one', `${ID}.jsonl`, { type: 'user' });
    w.log('one', `${ID}/subagents/agent-abc.jsonl`, { isSidechain: true });
    w.log('one', `${ID}/subagents/agent-abc.meta.json`, { secret: 1 });
    await w.after(1000);
    expect(w.lines.slice(-2)).toMatchObject([
      { log: 'S1', lines: [{ type: 'user' }] },
      { log: 'S1/A1', lines: [{ isSidechain: true }] },
    ]);
  });

  it('is never looked for with an id that is a path', async () => {
    const w = await started({ sessionId: '../other/secret' });
    w.log('other', 'secret.jsonl', { type: 'user' });
    await w.after(1000);
    expect(w.lines.filter((l) => l.log)).toEqual([]);
  });
});

describe('nothing personal', () => {
  const MARK = 'zebra';
  /** The same thing with a mark in every key and every value. */
  const marked = (depth: number): Record<string, unknown> => ({
    [`${MARK}Key`]: `${MARK} value`,
    [`/home/${MARK}/x`]: `C:\\Users\\${MARK}`,
    [`${MARK}Number`]: 4_815_162_342,
    [`${MARK}List`]: [`${MARK}`, 4_815_162_342],
    ...(depth > 0 && { [`${MARK}Object`]: marked(depth - 1) }),
  });

  /** Every field that the script knows, with values that it does not expect there. */
  const known = (names: string[]) =>
    names.flatMap((n) => [
      { [n]: `${MARK}: ${n}` },
      { [n]: 4_815_162_342 },
      { [n]: marked(1) },
      { [n]: [marked(1), MARK] },
    ]);
  const FILE =
    'pid sessionId version kind entrypoint status waitingFor statusUpdatedAt updatedAt startedAt promptedAt sessionSince procStart';
  const LOG =
    'type subtype permissionMode permissionDecision toolDenialKind toolDenialByPerson apiErrorType isSidechain isMeta isApiErrorMessage isAbortedMidStream pendingBackgroundAgentCount interruptedMessageId timestamp toolUseResult message';

  it('of any value or key gets out, whatever is in the files', async () => {
    const w = await started();
    const key = `4242.${MARK}.key`;
    w.write(key, `${MARK} credential`);
    w.recorder.folder('rename', key);
    for (const more of known([...FILE.split(' '), ...script.DROPPED.file])) {
      w.write(4242, { ...session(w), ...marked(2), ...more });
      await w.after(250);
    }
    w.write(4242, { ...session(w), cwd: path.join(w.play, MARK) });
    await w.after(250);
    w.write(4242, `{"${MARK}`);
    await w.after(250);
    for (const more of known([...LOG.split(' '), ...script.DROPPED.log]))
      w.log('one', `${ID}.jsonl`, { ...marked(2), ...more });
    for (const more of [
      ...known(['content', 'model', 'stop_reason', ...script.DROPPED.message]),
      { content: `[${MARK}]` },
      { content: [{ type: 'text', text: `[${MARK}]` }, marked(1)] },
      { content: [{ type: 'tool_use', name: MARK, input: marked(1) }] },
      { content: [{ type: 'tool_result', content: `[${MARK}]` }] },
    ])
      w.log('one', `${ID}.jsonl`, {
        type: 'user',
        message: { ...marked(1), ...more },
      });
    for (const inside of ['permissionDecision', 'toolUseResult'])
      for (const more of known([
        'decision',
        'source',
        'grantScope',
        'interrupted',
      ]))
        w.log('one', `${ID}.jsonl`, { [inside]: { ...marked(1), ...more } });
    w.log('one', `${ID}.jsonl`, `${MARK} is no JSON`);
    w.log('one', `${ID}/subagents/agent-${MARK}.jsonl`, marked(2));
    await w.after(1000);
    w.recorder.end();

    // All of it was read: a list that is too short would prove nothing.
    expect(w.lines.filter((l) => l.fields).length).toBeGreaterThan(80);
    expect(
      w.lines.flatMap((l) => (l.lines as unknown[]) ?? []).length
    ).toBeGreaterThan(400);
    expect(w.text.toLowerCase()).not.toContain(MARK);
    expect(w.text).not.toContain('4815162342');
    expect(w.text).not.toContain('4242');
    expect(w.text).not.toContain('Users');
    expect(w.text).not.toContain(path.basename(w.dir));
    expect(w.text).not.toContain('refused');
    expect(script.problemsOfRecording(w.text, 'x.jsonl')).toEqual([]);
  });

  it('never opens a .key file, and nothing outside of what it needs', async () => {
    const w = world();
    const touched: string[] = [];
    for (const name of Object.keys(nodeFs) as Array<keyof typeof nodeFs>) {
      const real = nodeFs[name];
      if (typeof real !== 'function' || !/^[a-z]/.test(name)) continue;
      const spy = (...args: unknown[]) => {
        if (typeof args[0] === 'string') touched.push(args[0]);
        return (real as (...a: unknown[]) => unknown)(...args);
      };
      vi.spyOn(nodeFs, name as 'openSync').mockImplementation(spy as never);
    }
    w.alive.add(4242);
    w.recorder.folder('rename', '4242.77aa.key');
    w.recorder.folder('change', '4242.key');
    await w.after(100);
    vi.restoreAllMocks();
    fs.writeFileSync(w.file('4242.77aa.key'), 'x');
    fs.writeFileSync(w.file('4242.key'), 'x');
    w.write(4242, session(w));
    w.write(777, session(w, { pid: 777, cwd: w.elsewhere }));
    w.log('one', `${ID}.jsonl`, { type: 'user' });
    w.log('one', 'another.jsonl', { type: 'user' });
    const opened: string[] = [];
    const open = nodeFs.openSync;
    vi.spyOn(nodeFs, 'openSync').mockImplementation((...args) => {
      opened.push(path.basename(String(args[0])));
      return open(...args);
    });
    w.recorder.folder('rename', '4242.77aa.key');
    w.recorder.folder('change', '4242.key');
    await w.after(1000);
    await w.after(1000);

    expect(touched.filter((t) => t.includes('.key'))).toEqual([]);
    expect([...new Set(opened)].sort()).toEqual([
      `${ID}.jsonl`,
      '4242.json',
      '777.json',
    ]);
    expect(w.lines.filter((l) => l.folder).map((l) => l.name)).toContain(
      'P1.x.key'
    );
  });

  it('is allowed by the rules that stand between a line and the file', () => {
    for (const line of [
      {
        at: 1,
        file: 'P1.json',
        by: 'timer',
        seen: 'changed',
        fields: { pid: 23144 },
      },
      { at: 1, file: '23144.json', by: 'timer', seen: 'missing' },
      {
        at: 1,
        file: 'P1.json',
        by: 'timer',
        seen: 'changed',
        fields: { cwd: '/home/x' },
      },
      {
        at: 1,
        file: 'P1.json',
        by: 'timer',
        seen: 'changed',
        fields: { title: 'x' },
      },
      { at: 1, log: 'S1', lines: [{ type: 'user', text: 'x' }] },
      { at: 1, log: 'S1', lines: [{ type: 'hello' }] },
      { at: T0, mark: 'begin', situation: 'turn', try: 1 },
      { at: 1, process: 'P1', alive: true, start: filetime(T0) },
      { at: 1, folder: 'rename', name: 'P1.0a1b.key' },
      { at: 1 },
      'x',
    ])
      expect(script.problemsOf(line), JSON.stringify(line)).not.toEqual([]);
  });

  it('gets into the file when the rules refuse a line', async () => {
    const w = await started();
    w.recorder.mark('begin', `${MARK} is no situation`, 1);
    expect(w.lines.at(-1)).toEqual({ at: 100, refused: 'mark.situation' });
  });

  it('of an error is told but its code and a line of the script', () => {
    // In parts, or `pnpm leaks` would find it here.
    const secret = ['', 'home', MARK, 'x'].join('/');
    const err = Object.assign(new Error(`no ${secret}`), { code: 'ENOENT' });
    err.stack = `Error: no ${secret}\n    at f (file://${secret}/record-claude-sessions.mjs:12:3)`;
    expect(script.describeError(err)).toEqual({ code: 'ENOENT', line: 12 });
    expect(
      script.describeError(new SyntaxError('"zebra" is no JSON')).code
    ).toBe('UNKNOWN');
    expect(script.describeError({ code: 'zebra' })).toEqual({
      code: 'UNKNOWN',
    });
    expect(script.describeError(undefined)).toEqual({ code: 'UNKNOWN' });
  });

  it('is lost when one look fails: the next one goes on', async () => {
    const w = await started();
    const read = nodeFs.readdirSync;
    vi.spyOn(nodeFs, 'readdirSync').mockImplementation(((p: string) => {
      if (p === w.sessions)
        throw Object.assign(new Error(`EIO ${p}`), { code: 'EIO' });
      return read(p);
    }) as never);
    await w.after(250);
    await w.after(250);
    const faults = w.lines.filter((l) => l.fault);
    expect(faults).toEqual([
      { at: 350, fault: 'EIO', line: expect.any(Number) },
    ]);
    vi.restoreAllMocks();
    w.write(4242, session(w, { status: 'busy' }));
    await w.after(250);
    expect(w.lines.at(-1)).toMatchObject({ fields: { status: 'busy' } });
  });
});

describe('the event of a hook', () => {
  const said = {
    event: 'Notification',
    session: ID,
    kind: 'permission_prompt',
    names: ['session_id', 'notification_type', 'message', 'hook_event_name'],
  };
  const hooks = (w: World) => w.lines.filter((line) => line.hook);

  it('is a line with the words, the stand-in of its session and the names of its fields', async () => {
    const w = await started();
    w.now += 50;
    w.recorder.hook(said);
    w.recorder.hook({ ...said, event: 'Stop', kind: null });
    const line = {
      at: 150,
      hook: 'Notification',
      session: 'S1',
      type: 'permission_prompt',
      payload: [
        'hook_event_name',
        'message',
        'notification_type',
        'session_id',
      ],
    };
    const { type, ...without } = line;
    expect(type).toBe('permission_prompt');
    expect(hooks(w)).toEqual([line, { ...without, hook: 'Stop' }]);
    w.recorder.end();
    expect(
      script.problemsOfRecording(w.text, 'claude-code-sessions-1.jsonl')
    ).toEqual([]);
  });

  it('comes behind what the file said at that moment', async () => {
    const w = await started();
    w.write(4242, session(w, { status: 'busy' }));
    w.recorder.hook(said);
    const [file, hook] = w.lines.slice(-2);
    expect(file.fields).toMatchObject({ status: 'busy' });
    expect(hook).toMatchObject({ hook: 'Notification' });
  });

  it('is held until its session is known to be ours, and has its own time', async () => {
    const w = world();
    w.recorder.hook(said);
    expect(hooks(w)).toEqual([]);
    w.alive.add(4242);
    w.write(4242, session(w));
    await w.after(100);
    expect(hooks(w)).toMatchObject([{ at: 0, session: 'S1' }]);
  });

  it('is nothing of a session elsewhere, and not that there is one', async () => {
    const w = await started();
    w.alive.add(7);
    w.write(7, session(w, { pid: 7, cwd: w.elsewhere, sessionId: 'other' }));
    await w.after(100);
    const before = w.text;
    for (let n = 0; n < 100; n++)
      w.recorder.hook({ ...said, session: 'other' });
    w.recorder.hook({ ...said, session: `nobody-has-this` });
    await w.after(100);
    expect(w.text).toBe(before);
    // And there is room for ours all the same.
    w.recorder.hook(said);
    expect(hooks(w)).toMatchObject([{ session: 'S1' }]);
  });

  it('has a stand-in for a word that is on no list, and asks for a new name', async () => {
    const w = await started();
    w.recorder.hook({
      ...said,
      event: 'NewEvent',
      kind: 'zebra_prompt',
      names: ['session_id', 'brand_new', 'C:\\zebra'],
    });
    expect(hooks(w)).toMatchObject([
      { hook: 'other-1', type: 'other-2', payload: ['session_id'] },
    ]);
    const { ask, notAsked } = w.recorder.questions([]);
    expect(ask.map(({ text }) => text)).toEqual([
      'zebra_prompt',
      'brand_new',
      'NewEvent',
    ]);
    expect(notAsked).toBe(1);
    ask.find(({ text }) => text === 'brand_new')!.keep();
    w.recorder.end();
    expect(w.text).not.toContain('zebra');
    expect(w.lines.at(-1)).toMatchObject({
      names: ['brand_new'],
      dropped: { hook: ['brand_new'] },
    });
  });

  it.each([
    ['a path in place of a name', { payload: ['/srv/zebra'] }],
    ['a name that nobody knows', { payload: ['zebra'] }],
    ['the value of a field', { message: 'zebra' }],
    ['an id as Claude Code has it', { session: ID }],
    ['an event of its own', { hook: 'Zebra' }],
    ['a type of its own', { type: 'zebra' }],
  ])('is refused by the rules with %s', (_what, change) => {
    const line = { at: 1, hook: 'Stop', session: 'S1', payload: [] };
    expect(script.problemsOf(line)).toEqual([]);
    const problems = script.problemsOf({ ...line, ...change });
    expect(problems).toHaveLength(1);
    expect(problems.join()).not.toMatch(/zebra/i);
  });
});

describe('what is not on the list', () => {
  it('is other-1 for a word, and the owner decides at the end', async () => {
    const w = await started({ status: 'pondering' });
    w.write(4242, session(w, { status: 'x'.repeat(61) }));
    await w.after(250);
    w.write(4242, session(w, { status: 'pondering', waitingFor: 'moon' }));
    await w.after(250);
    expect(
      w.lines.filter((l) => l.fields).map((l) => l.fields!.status)
    ).toEqual(['other-1', 'other-2', 'other-1']);

    const { ask, notAsked } = w.recorder.questions([]);
    expect(ask.map((q) => q.text)).toEqual(['pondering', 'moon']);
    expect(ask[0].about).toContain('status');
    expect(notAsked).toBe(1);
    ask[0].keep();
    w.recorder.end();
    expect(w.lines.at(-1)).toMatchObject({
      end: true,
      words: { 'other-1': 'pondering' },
    });
    expect(w.text).not.toContain('moon');
  });

  it('is a name of a field that he keeps, or a count', async () => {
    const w = await started({
      name: 'play',
      peerProtocol: 1,
      brandNew: 1,
      notMine: 1,
      'C:\\x': 1,
    });
    w.log('one', `${ID}.jsonl`, { uuid: 1, message: { usage: 1, alsoNew: 1 } });
    await w.after(1000);
    const { ask, notAsked } = w.recorder.questions([]);
    expect(ask.map((q) => q.text)).toEqual(['brandNew', 'alsoNew', 'notMine']);
    expect(notAsked).toBe(1);
    ask.filter((q) => q.text !== 'notMine').forEach((q) => q.keep());
    w.recorder.end();
    expect(w.lines.at(-1)).toEqual({
      end: true,
      words: {},
      names: ['alsoNew', 'brandNew'],
      dropped: {
        file: ['brandNew', 'name', 'peerProtocol'],
        log: ['uuid'],
        message: ['alsoNew', 'usage'],
      },
      droppedOther: 2,
    });
  });

  it('is not even a question when it has the shape of a token', async () => {
    const token = 'a1b2c3d4'.repeat(4);
    const w = await started({ status: `ghp_${token}`, [`npm_${token}`]: 1 });
    w.write(4242, session(w, { status: `sk-ant-${token}` }));
    await w.after(250);
    expect(w.recorder.questions([])).toMatchObject({ ask: [], notAsked: 3 });
    w.recorder.end();
    expect(w.text).not.toContain(token);
  });

  it('is not even a question when a name of this computer is in it', async () => {
    const w = await started({ status: 'at-Zebra-desk', zebraField: 1 });
    expect(w.recorder.questions(['zebra', ''])).toMatchObject({
      ask: [],
      notAsked: 2,
    });
  });

  it('does not grow without an end', async () => {
    const w = await started();
    for (let i = 0; i < 60; i++) {
      w.write(4242, session(w, { status: `word-${i}`, [`name${i}`]: i }));
      await w.after(10);
    }
    expect(w.lines.at(-1)!.fields!.status).toBe('other-more');
    w.recorder.end();
    expect(script.problemsOfRecording(w.text, 'x.jsonl')).toEqual([]);
  });
});
