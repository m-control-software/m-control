import { describe, expect, it } from 'vitest';
import {
  type AskedFor,
  ClaudeLogs,
  type LogFiles,
  type LogNotRead,
} from '../src/claude-logs';
import { FakeClock } from './fake-clock';
import { EIGHT } from './readings';

/** Which log belongs to a session, and when it is read. The files are made up. */

const ID = '11111111-aaaa';
const signal = new AbortController().signal;
const line = (ms: number, stop = 'end_turn') =>
  `${JSON.stringify({
    type: 'assistant',
    timestamp: new Date(EIGHT + ms).toISOString(),
    message: { stop_reason: stop, content: 'zebra' },
  })}\n`;

interface MadeUpLog {
  text: string;
  changedAt: number;
  isFile?: boolean;
}

/** A folder `projects`. It notes what is looked at and read. */
class Projects implements LogFiles {
  readonly clock = new FakeClock();
  /** By folder, and then by name. null: there is no `projects`. */
  logs: Record<string, Record<string, MadeUpLog>> | null = {};
  lists = 0;
  looked: string[] = [];
  read: string[] = [];
  told: [number, LogNotRead][] = [];
  /** How many calls are open at this moment, at the most. */
  most = 0;
  private open = 0;

  readonly of = new ClaudeLogs({
    files: this,
    clock: this.clock,
    onNotRead: (pid, because) => this.told.push([pid, because]),
  });

  put(folder: string, text = line(1), changedAt = 1, name = `${ID}.jsonl`) {
    this.logs = {
      ...this.logs,
      [folder]: { ...this.logs?.[folder], [name]: { text, changedAt } },
    };
  }
  private async one<T>(act: () => T): Promise<T> {
    this.open += 1;
    this.most = Math.max(this.most, this.open);
    await null;
    this.open -= 1;
    return act();
  }
  folders = () =>
    this.one(() => {
      this.lists += 1;
      return this.logs && Object.keys(this.logs);
    });
  look = (folder: string, name: string) =>
    this.one(() => {
      this.looked.push(folder);
      const log = this.logs?.[folder]?.[name];
      if (!log) return null;
      const { text, changedAt, isFile = true } = log;
      return { isFile, bytes: text.length, changedAt };
    });
  readEnd = (folder: string, name: string, bytes: number) =>
    this.one(() => {
      this.read.push(folder);
      const text = this.logs?.[folder]?.[name]?.text;
      if (text === undefined) return null;
      return { text: text.slice(-bytes), isWhole: text.length <= bytes };
    });

  /** One read of the registry, a second after the one before, that asks for these. */
  async asks(...sessions: (Partial<AskedFor> & { pid?: number })[]) {
    await this.clock.pass(1000);
    this.looked = [];
    this.of.begin(sessions.map(({ pid = 12 }) => pid));
    const said: string[] = [];
    for (const { pid = 12, ...more } of sessions) {
      const asked = { agentId: ID, since: 'a', isDialog: false, ...more };
      const last = await this.of.lastMessage(pid, asked, signal);
      said.push(last ? `${last.is} ${last.at - EIGHT}` : 'nothing');
    }
    return said;
  }
}
const folders = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => `f${i + from}`);

describe('finding a log', () => {
  it.each([
    null,
    '',
    'short',
    '../../aaaaaaaa',
    '..\\..\\aaaaaaaa',
    'aaaaaaaa.b',
    'aaaaaaaa/b',
    'aaaaaaaa\n',
    'aaaa aaaa',
    'aaaaaaaż',
    'a'.repeat(65),
  ])('looks for nothing with the id %j', async (agentId) => {
    const p = new Projects();
    p.put('shop', line(1), 1, `${agentId}.jsonl`);
    expect(await p.asks({ agentId })).toEqual(['nothing']);
    expect(p.lists + p.looked.length).toBe(0);
    expect(p.told).toEqual([]);
  });

  it.each(['a'.repeat(8), 'Aa0-'.repeat(16)])(
    'takes %s as an id',
    async (agentId) => {
      const p = new Projects();
      p.put('shop', line(1), 1, `${agentId}.jsonl`);
      expect(await p.asks({ agentId })).toEqual(['finished 1']);
    }
  );

  it('looks into one folder after the other, and not again once it was found', async () => {
    const p = new Projects();
    p.logs = { a: {}, b: {}, c: {} };
    p.put('b');
    expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.looked).toEqual(['a', 'b', 'c']);
    expect(p.most).toBe(1);
    for (let read = 0; read < 20; read++) {
      expect(await p.asks({ since: 'x'.repeat(read) })).toEqual(['finished 1']);
      expect(p.looked).toEqual(['b']);
    }
    expect(p.lists).toBe(1);
  });

  it('says nothing of one that is not there, nor of no folder at all', async () => {
    const p = new Projects();
    p.put('a', line(1), 1, 'another-one.jsonl');
    expect(await p.asks({})).toEqual(['nothing']);
    p.logs = null;
    expect(await p.asks({ pid: 13 })).toEqual(['nothing']);
    expect(p.told).toEqual([]);
  });

  it('looks for one for 5 s after the session did something, and then no more', async () => {
    const p = new Projects();
    p.put('a', line(1), 1, 'another-one.jsonl');
    for (let read = 0; read < 20; read++)
      expect(await p.asks({})).toEqual(['nothing']);
    expect(p.lists).toBe(5);
    for (let read = 0; read < 20; read++) await p.asks({ since: 'b' });
    expect(p.lists).toBe(10);
    await p.asks({ since: 'c' });
    p.put('a');
    expect(await p.asks({ since: 'c' })).toEqual(['finished 1']);
    expect(p.lists).toBe(12);
  });

  it('looks into 2,000 folders at the most', async () => {
    const p = new Projects();
    p.logs = Object.fromEntries(folders(2100).map((f) => [f, {}]));
    p.put('f2050');
    expect(await p.asks({})).toEqual(['nothing']);
    expect(p.looked).toEqual(folders(2000));
    // Said once, and not for each session.
    expect(p.told).toEqual([[12, 'too-many-folders']]);
    await p.asks({ pid: 14, agentId: '22222222-bbbb' });
    expect(p.told).toHaveLength(1);
    p.put('f1999');
    expect(await p.asks({ pid: 13 })).toEqual(['finished 1']);
  });

  it('looks for as many as fit into 2,000 looks of one read, and for the others in the next ones', async () => {
    const p = new Projects();
    p.logs = Object.fromEntries(folders(900).map((f) => [f, {}]));
    p.put('f5');
    const five = [1, 2, 3, 4, 5].map((pid) => ({ pid }));
    const found = (n: number) =>
      five.map((_, i) => (i < n ? 'finished 1' : 'nothing'));
    expect(await p.asks(...five)).toEqual(found(2));
    expect(p.looked).toHaveLength(1800);
    expect(await p.asks(...five)).toEqual(found(4));
    expect(await p.asks(...five)).toEqual(found(5));
    expect(p.lists).toBe(3);
  });

  it('looks for the log of a dialog whatever was looked for in that read', async () => {
    const p = new Projects();
    p.logs = Object.fromEntries(folders(2000).map((f) => [f, {}]));
    p.put('f5');
    expect(
      await p.asks({ pid: 1 }, { pid: 2 }, { pid: 3, isDialog: true })
    ).toEqual(['finished 1', 'nothing', 'finished 1']);
  });

  it('finds one that moves to another folder in the read that misses it', async () => {
    const p = new Projects();
    p.put('a');
    await p.asks({});
    p.logs = { a: {} };
    p.put('b', line(1) + line(2), 2);
    expect(await p.asks({})).toEqual(['finished 2']);
    expect(p.looked).toEqual(['a', 'a', 'b']);
  });

  it('looks for 5 s for one that is gone', async () => {
    const p = new Projects();
    p.put('a');
    await p.asks({});
    p.logs = { a: {} };
    for (let read = 0; read < 4; read++)
      expect(await p.asks({})).toEqual(['nothing']);
    p.put('b');
    expect(await p.asks({})).toEqual(['finished 1']);
    p.logs = { a: {} };
    for (let read = 0; read < 20; read++)
      expect(await p.asks({})).toEqual(['nothing']);
    expect(p.lists).toBe(1 + 5 + 5);
    expect(p.told).toEqual([]);
  });

  it('takes the one that changed last, and a file before anything else', async () => {
    const p = new Projects();
    p.put('a', line(1), 5);
    p.put('b', line(2), 9);
    p.put('c', line(3), 7);
    p.put('d', line(4), 99);
    p.logs!.d[`${ID}.jsonl`].isFile = false;
    expect(await p.asks({})).toEqual(['finished 2']);
    expect(p.read).toEqual(['b']);
  });

  /** A time of the clock of these logs, as a session file says it. */
  const time = (ms: number) => new Date(ms).toISOString();

  it('goes over to another one that is written to, when its own is older than what the session did', async () => {
    const p = new Projects();
    p.put('live', line(1), 10_000);
    p.put('copy', line(1), 20_000);
    expect(await p.asks({ since: time(9000) })).toEqual(['finished 1']);
    expect(p.read).toEqual(['copy']);
    // A turn: its end is in the session file first.
    expect(await p.asks({ since: time(60_000) })).toEqual(['finished 1']);
    p.put('live', line(1) + line(2), 60_100);
    expect(await p.asks({ since: time(60_000) })).toEqual(['finished 2']);
    p.put('live', line(1) + line(2) + line(3), 90_000);
    expect(await p.asks({ since: time(90_020) })).toEqual(['finished 3']);
    expect(p.looked).toEqual(['live']);
    expect(p.lists).toBe(3);
  });

  it('looks for a newer one for 5 s after each thing that the session did, and keeps its own', async () => {
    const p = new Projects();
    p.put('a', line(1), 10_000);
    p.logs!.b = {};
    await p.asks({ since: time(10_000) });
    // A log can be some tenths of a second older than its session file.
    await p.asks({ since: time(11_000) });
    expect(p.lists).toBe(1);
    for (let read = 0; read < 20; read++)
      expect(await p.asks({ since: time(11_001) })).toEqual(['finished 1']);
    expect(p.lists).toBe(1 + 5);
    // Gone after that, and looked for as any other.
    delete p.logs!.a[`${ID}.jsonl`];
    p.put('b', line(1) + line(2), 11_000);
    expect(await p.asks({ since: time(11_001) })).toEqual(['finished 2']);
  });

  /** A session whose own log is in the first of three folders, and that changes with every read. */
  const restless = async () => {
    const p = new Projects();
    p.logs = { a: {}, b: {}, c: {} };
    p.put('a', line(1), 10_000);
    await p.asks({ since: time(10_000) });
    let change = 0;
    const asks = async (more: Partial<AskedFor> = {}) => {
      change += 1;
      return p.asks({ since: time(60_000 + change), ...more });
    };
    /** How often all folders were looked through in so many reads, one a second. */
    const searches = async (reads: number, more?: Partial<AskedFor>) => {
      let looks = 0;
      for (let read = 0; read < reads; read++) {
        expect(await asks(more)).toEqual(['finished 1']);
        // One look is at its own log.
        looks += p.looked.length - 1;
      }
      return looks / 3;
    };
    return { p, asks, searches };
  };

  it('looks for a newer one 12 times in a minute, however often the session changes', async () => {
    const { searches } = await restless();
    expect(await searches(60)).toBe(12);
    expect(await searches(60)).toBe(12);
    expect(await searches(600)).toBe(120);
  });

  it('looks for a newer one of a dialog that has just opened, whatever was looked for before', async () => {
    const { p, asks, searches } = await restless();
    await searches(20);
    p.put('b', line(1) + line(2, 'tool_use'), 60_000);
    expect(await asks()).toEqual(['finished 1']);
    const since = time(70_000);
    const dialog = { pid: 12, since, isDialog: true };
    p.logs!.b = {};
    expect(await p.asks(dialog)).toEqual(['finished 1']);
    // The second look of the same read, 0.4 s later.
    await p.clock.pass(400);
    p.put('b', line(1) + line(2, 'tool_use'), 70_100);
    const asked = { agentId: ID, since, isDialog: true };
    expect(await p.of.lastMessage(12, asked, signal)).toMatchObject({
      is: 'called',
    });
  });

  it('looks no more often for a dialog that stays open', async () => {
    const { p, searches } = await restless();
    await searches(20);
    const dialog = { since: time(70_000), isDialog: true };
    for (const looked of [4, 1, 1]) {
      await p.asks(dialog);
      expect(p.looked).toHaveLength(looked);
    }
  });

  it('has no such limit for one that is gone: it is found where it went', async () => {
    const { p, asks, searches } = await restless();
    await searches(20);
    p.logs = { a: {}, b: {}, c: {} };
    p.put('c', line(1) + line(2), 60_000);
    expect(await asks()).toEqual(['finished 2']);
  });

  it('has no such limit while it knows no log at all: the first prompt can come at any time', async () => {
    const p = new Projects();
    p.logs = { a: {} };
    for (let read = 0; read < 30; read++) await p.asks({ since: time(read) });
    expect(p.lists).toBe(30);
    p.put('a');
    expect(await p.asks({ since: time(99) })).toEqual(['finished 1']);
  });

  it('keeps its own when the read has no time left to look for a newer one', async () => {
    const p = new Projects();
    p.logs = Object.fromEntries(folders(1500).map((f) => [f, {}]));
    p.put('f5', line(1), 10_000);
    await p.asks({ pid: 1 });
    await p.asks({ pid: 1 }, { pid: 2 });
    const since = time(60_000);
    expect(await p.asks({ pid: 1, since }, { pid: 2, since })).toEqual([
      'finished 1',
      'finished 1',
    ]);
    expect(p.looked).toHaveLength(1 + 1500 + 1);
  });

  it('forgets a log with its session id, and with its process', async () => {
    const p = new Projects();
    const other = '22222222-bbbb';
    p.put('a');
    p.put('a', line(2), 1, `${other}.jsonl`);
    await p.asks({});
    expect(await p.asks({ agentId: other })).toEqual(['finished 2']);
    expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.lists).toBe(3);
    await p.asks();
    expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.lists).toBe(4);
    await p.asks({ agentId: '..' });
    await p.asks({});
    expect(p.lists).toBe(5);
  });
});

describe('reading a log', () => {
  it('happens only when its size or its time has changed', async () => {
    const p = new Projects();
    p.put('a', line(1), 1);
    for (let read = 0; read < 60; read++)
      expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.read).toHaveLength(1);
    p.put('a', line(2), 1);
    expect(await p.asks({})).toEqual(['finished 1']);
    p.put('a', line(2), 2);
    expect(await p.asks({})).toEqual(['finished 2']);
    p.put('a', line(2) + line(3), 2);
    expect(await p.asks({})).toEqual(['finished 3']);
    expect(p.read).toHaveLength(3);
  });

  it('takes the last 256 kB, and no half line', async () => {
    const p = new Projects();
    const size = line(2).length;
    const fill = (bytes: number) => `${'x'.repeat(bytes - 1)}\n`;
    p.put('a', line(2) + fill(256 * 1024 - size));
    expect(await p.asks({})).toEqual(['finished 2']);
    p.put('a', `\n${line(2)}${fill(256 * 1024 - size)}`);
    expect(await p.asks({})).toEqual(['nothing']);
    expect(p.told).toEqual([[12, 'too-long']]);
  });

  it('says once for a session that its last message is too far from the end', async () => {
    const p = new Projects();
    const long = `"${'x'.repeat(300_000)}"\n`;
    for (let read = 0; read < 3; read++) {
      p.put('a', long, read);
      expect(await p.asks({ pid: 1 }, { pid: 2 })).toEqual([
        'nothing',
        'nothing',
      ]);
    }
    expect(p.told).toEqual([
      [1, 'too-long'],
      [2, 'too-long'],
    ]);
    // A short log without a message is no fault: it is new, or of another version.
    p.put('b', '{"type":"mode"}\n', 1, '33333333.jsonl');
    await p.asks({ pid: 3, agentId: '33333333' });
    expect(p.told).toHaveLength(2);
  });

  it('opens no link, no pipe and no folder, and says so once', async () => {
    const p = new Projects();
    p.put('a');
    p.logs!.a[`${ID}.jsonl`].isFile = false;
    expect(await p.asks({})).toEqual(['nothing']);
    expect(await p.asks({})).toEqual(['nothing']);
    expect(p.read).toEqual([]);
    expect(p.told).toEqual([[12, 'no-file']]);
  });

  it('can miss it after the look, and finds it again', async () => {
    const p = new Projects();
    p.put('a');
    const { readEnd } = p;
    p.readEnd = async () => null;
    expect(await p.asks({})).toEqual(['nothing']);
    p.readEnd = readEnd;
    expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.told).toEqual([]);
  });

  const zebra = () => Promise.reject(new Error("EACCES, open '/zebra'"));
  it.each(['folders', 'look', 'readEnd'] as const)(
    'that fails at %s costs only this, is told in one word, and is tried again',
    async (what) => {
      const p = new Projects();
      p.put('a');
      const { [what]: before } = p;
      p[what] = zebra;
      expect(await p.asks({})).toEqual(['nothing']);
      await p.asks({ since: 'b' });
      expect(p.told).toEqual([[12, 'not-opened']]);
      p[what] = before as never;
      expect(await p.asks({ since: 'c' })).toEqual(['finished 1']);
    }
  );

  it('finds a log although another folder cannot be looked into', async () => {
    const p = new Projects();
    p.logs = { a: {} };
    p.put('b');
    const { look } = p;
    p.look = (folder, name) => (folder === 'a' ? zebra() : look(folder, name));
    expect(await p.asks({})).toEqual(['finished 1']);
    expect(p.told).toEqual([]);
  });

  it('ends when the read is given up, and tells no fault', async () => {
    const p = new Projects();
    p.logs = { a: {}, b: {} };
    p.put('c');
    const abort = new AbortController();
    const { look } = p;
    p.look = (folder, name) => {
      abort.abort();
      return look(folder, name);
    };
    p.of.begin([12]);
    const asked = { agentId: ID, since: null, isDialog: false };
    await expect(p.of.lastMessage(12, asked, abort.signal)).rejects.toThrow(
      'aborted'
    );
    expect(p.looked).toEqual(['a']);
    expect(p.told).toEqual([]);
  });
});
