import {
  type ConversationEntry,
  SessionConversation,
} from '@m-control/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITS } from '../src/claude-conversation';
import { SIZES, type Sizes } from '../src/claude-conversations';
import type { ConversationAsked } from '../src/conversation';
import { AGENT_ID, HUB_ID, type MadeUpLog, MadeUpLogs } from './made-up-logs';
import { calls, ofAgent, prompt, says, text } from './log-lines';
import { MARK } from './recording';

/** A part of a log for one request, with each limit at its edge. The logs are made up. */

/**
 * A 64th of the real limits. With those, half of these tests would go through many megabytes, and take
 * minutes when the code is changed on purpose.
 */
const KB = 16;
const MB = 1024 * KB;
const SMALL: Sizes = {
  part: 256 * KB,
  parsed: 2 * MB,
  line: 8 * MB,
  lookedThrough: 16 * MB,
};
const small = (content?: MadeUpLog['content']) =>
  new MadeUpLogs(content, SMALL);

const log = (...lines: string[]) => lines.map((line) => `${line}\n`).join('');
/** A line of exactly so many bytes, whose text begins with a word. */
const sized = (bytes: number, word = 'x') => {
  const empty = says(`${word} `).length;
  return says(`${word} ${'.'.repeat(bytes - empty)}`);
};
/** A line of so many bytes that is no message. */
const noise = (bytes: number) => {
  const empty = JSON.stringify({ type: 'x', a: '' }).length;
  return JSON.stringify({ type: 'x', a: '.'.repeat(bytes - empty) });
};
const many = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => says(`say ${from + i}`));

const word = (entry: ConversationEntry) =>
  entry.kind === 'said'
    ? entry.text.split(' .')[0].slice(0, 20)
    : entry.kind === 'note'
      ? entry.is
      : entry.kind;

/** One request. What it says goes through the contract. */
async function ask(logs: MadeUpLogs, more: Partial<ConversationAsked> = {}) {
  const { part, because } = await logs.ask(more);
  const session = { hubId: HUB_ID, id: HUB_ID };
  expect(SessionConversation.parse({ ...session, ...part })).toEqual({
    ...session,
    ...part,
  });
  return { ...part, said: part.entries.map(word), because };
}

/** Every answer from the end to the beginning, the latest first. */
async function askAll(logs: MadeUpLogs, most = 20) {
  const answers = [await ask(logs)];
  for (let { older } = answers[0]; older !== null; ) {
    const next = await ask(logs, { before: older });
    answers.push(next);
    older = next.older;
    if (answers.length > most) throw new Error('it never ends');
  }
  return answers;
}

const read = (logs: MadeUpLogs) =>
  logs.reads.reduce((sum, [, bytes]) => sum + bytes, 0);

afterEach(() => {
  vi.restoreAllMocks();
});

it('has limits for one request', () => {
  expect(SIZES).toEqual({
    part: 262_144,
    parsed: 2_097_152,
    line: 8_388_608,
    lookedThrough: 16_777_216,
  });
});

// With the real limits: the line of 1.9 MB that three pictures in a prompt make.
it('has the text of a prompt with three pictures', async () => {
  const data = 'A'.repeat(645_000);
  const picture = { type: 'image', source: { type: 'base64', data } };
  const line = prompt([text('What is on them?'), picture, picture, picture]);
  const answer = await ask(new MadeUpLogs(log(line, says('Three cats.'))));
  expect(answer.said).toEqual(['What is on them?', 'Three cats.']);
  expect(JSON.stringify(answer)).not.toContain('AAAA');
});

describe('the end of a conversation', () => {
  it('is all of a small one, with the place behind it', async () => {
    const content = log(prompt('Hello'), says('Good day.'));
    const logs = small(content);
    const answer = await ask(logs);
    expect(answer).toMatchObject({
      readable: 'yes',
      reset: true,
      said: ['Hello', 'Good day.'],
      more: false,
      older: null,
      because: null,
    });
    expect(answer.newer).toMatch(
      new RegExp(`^[0-9a-f]{8}\\.${content.length}$`)
    );
  });

  it('is empty for an empty log, and has a place', async () => {
    const answer = await ask(small(''));
    expect(answer).toMatchObject({ readable: 'yes', said: [], older: null });
    expect(answer.newer).toMatch(/\.0$/);
  });

  it('has nothing of a last line without its end, until it has one', async () => {
    const half = says('not yet').slice(0, 30);
    const logs = small(log(says('before')) + half);
    const first = await ask(logs);
    expect(first.said).toEqual(['before']);
    logs.put(log(says('before')) + says('not yet'));
    const second = await ask(logs, { after: first.newer });
    expect(second).toMatchObject({ said: [], more: false, newer: first.newer });
    logs.put(log(says('before'), says('not yet')));
    const third = await ask(logs, { after: first.newer });
    expect(third).toMatchObject({ reset: false, said: ['not yet'] });
    // Also when it is the only one, and longer than a part.
    const alone = small('x'.repeat(300 * KB));
    expect(await ask(alone)).toMatchObject({ said: [], older: null });
    const long = small(log(says('before')) + 'x'.repeat(300 * KB));
    expect(await ask(long)).toMatchObject({ said: ['before'] });
  });

  it('skips a line that is no JSON, and nothing else', async () => {
    const half = `{"type":"assistant","credential":"${MARK}`;
    const logs = small(log(says('a'), half, '', says('b')));
    const answer = await ask(logs);
    expect(answer.said).toEqual(['a', 'b']);
    expect(JSON.stringify(answer)).not.toContain(MARK);
  });

  it('is read in parts, and no letter is cut at their borders', async () => {
    // Two and three bytes each, so some of them are on a border.
    const long = says('zażółć gęślą jaźń 漢字 '.repeat(20 * KB));
    const logs = small(log(says('a'), long, says('b')));
    const { entries } = await ask(logs);
    expect(logs.reads.every(([, bytes]) => bytes <= 256 * KB)).toBe(true);
    expect(logs.reads.length).toBeGreaterThan(2);
    expect(JSON.stringify(entries)).not.toContain('\ufffd');
    expect(entries).toHaveLength(3);
  });

  it('is the same wherever the parts begin', async () => {
    for (let more = 0; more < 130; more++) {
      const logs = small(
        log(says('first'), sized(256 * KB - 130 + more, 'long'), says('last'))
      );
      const { said, older } = await ask(logs);
      expect([said, older]).toEqual([['first', 'long', 'last'], null]);
    }
  });
});

describe('what one request parses', () => {
  const line = sized(256 * KB, 'x');

  it('is 2 MB, and the rest is for the next one', async () => {
    const logs = small(log(...Array(9).fill(line)));
    const first = await ask(logs);
    expect(first.said).toHaveLength(8);
    const answers = await askAll(logs);
    expect(answers.map(({ said }) => said.length)).toEqual([8, 1]);
    // What is no message counts too.
    const quiet = small(log(says('a'), ...Array(8).fill(noise(256 * KB))));
    expect((await askAll(quiet)).map(({ said }) => said)).toEqual([[], ['a']]);
    const less = small(
      log(says('a'), ...Array(7).fill(noise(256 * KB)), noise(200 * KB))
    );
    expect((await ask(less)).said).toEqual(['a']);
  });

  it('does not depend on the size of the log', async () => {
    const end = Buffer.from(
      log(...Array(12).fill(noise(256 * KB)), says('last'))
    );
    const size = 200 * MB;
    const logs = small({
      size,
      at: (from, to) =>
        from >= size - end.length
          ? end.subarray(from - size + end.length, to - size + end.length)
          : Buffer.alloc(to - from, 'x'),
    });
    const parsed = vi.spyOn(JSON, 'parse');
    expect((await ask(logs)).said).toEqual(['last']);
    const sum = parsed.mock.calls.reduce((all, [one]) => all + one.length, 0);
    expect(sum).toBeLessThanOrEqual(2 * MB);
    expect(read(logs)).toBeLessThanOrEqual(2 * MB + 3 * 256 * KB);
  });

  it('is one line above that, alone', async () => {
    const large = noise(3 * MB);
    const logs = small(log(says('a'), large, says('b')));
    const answers = await askAll(logs);
    expect(answers.map(({ said }) => said)).toEqual([['b'], [], ['a']]);
    const first = await ask(logs);
    const forwards = await ask(logs, {
      after: first.older!.replace(/\.\d+$/, '.0'),
    });
    expect(forwards).toMatchObject({ said: ['a'], more: true });
  });

  it('goes through a part of a log of blank lines too', async () => {
    const blank = (count: number) => '\n'.repeat(count);
    const most = SMALL.parsed / 64;
    const logs = small(log(says('a')) + blank(most + 1));
    const answers = await askAll(logs);
    expect(answers.map(({ said }) => said)).toEqual([[], ['a']]);
    await logs.ask();
    expect(logs.backs).toBeGreaterThanOrEqual(7);
    const after = answers[0].newer!.replace(/\.\d+$/, '.0');
    expect(await ask(logs, { after })).toMatchObject({
      said: ['a'],
      more: true,
    });
    const less = small(log(says('a')) + blank(most - 10));
    expect((await ask(less)).said).toEqual(['a']);
  });

  it('gives the thread back between 256 kB, or one line above that', async () => {
    const lines = [
      ...Array(40).fill(noise(50 * KB)),
      noise(100 * KB),
      ...Array(6).fill(noise(256 * KB)),
    ];
    for (const after of [false, true]) {
      const logs = small(log(says('a'), ...lines, says('b')));
      const older = (await ask(logs)).older!;
      const slices: number[][] = [[]];
      logs.onBack = () => slices.push([]);
      const parse = JSON.parse;
      vi.spyOn(JSON, 'parse').mockImplementation((line: string) => {
        slices.at(-1)!.push(line.length);
        return parse(line) as unknown;
      });
      const cursor = older.replace(/\.\d+$/, '.0');
      await logs.ask(after ? { after: cursor } : {});
      vi.restoreAllMocks();
      for (const slice of slices) {
        const sum = slice.reduce((a, b) => a + b, 0);
        expect(slice.length === 1 || sum <= 256 * KB).toBe(true);
      }
      expect(logs.backs).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('a line that is too large', () => {
  it('is a note above 8 MB, and is read up to there', async () => {
    const fits = small(log(says('a'), sized(8 * MB, 'long')));
    const { entries } = await ask(fits);
    expect(entries).toMatchObject([{ kind: 'said', cut: expect.any(Number) }]);

    const content = log(says('a'), sized(8 * MB + 1, 'long'), says('b'));
    const logs = small(content);
    const answers = await askAll(logs);
    expect(answers.map(({ said }) => said)).toEqual([
      ['b'],
      ['a', 'too-large'],
    ]);
    expect(answers[1].entries[1]).toEqual({
      kind: 'note',
      // The place where it begins, in every answer.
      id: `${log(says('a')).length}.0`,
      at: null,
      is: 'too-large',
    });
    const after = answers[1].newer!.replace(/\.\d+$/, '.0');
    expect(await ask(logs, { after })).toMatchObject({
      said: ['a'],
      more: true,
    });
    const rest = log(says('a')).length;
    expect(
      await ask(logs, { after: after.replace(/\.0$/, `.${rest}`) })
    ).toMatchObject({
      entries: [{ id: `${rest}.0`, is: 'too-large' }, { kind: 'said' }],
      more: false,
    });
  });

  it('is a note with more than 64 levels of brackets, but not for those in a text', async () => {
    const nested = (depth: number, inner = '1') =>
      // Two levels are of the line itself: its object and the list of its parts.
      prompt([text('deep')], { a: 0 }).replace(
        '"a":0',
        `"a":${'['.repeat(depth)}${inner}${']'.repeat(depth)}`
      );
    expect((await ask(small(log(nested(63))))).said).toEqual(['deep']);
    expect((await ask(small(log(nested(64))))).said).toEqual(['too-large']);
    const objects = `{"a":`.repeat(70) + '1' + '}'.repeat(70);
    expect((await ask(small(log(objects)))).said).toEqual(['too-large']);
    const inText = [
      says(`"\\${'['.repeat(70)}`),
      says(`${'{'.repeat(70)}\\`),
      // They are closed again.
      prompt('flat', { a: Array(70).fill([{}]) }),
    ];
    expect((await ask(small(log(...inText)))).entries).toMatchObject([
      { kind: 'said' },
      { kind: 'said' },
      { kind: 'said', text: 'flat' },
    ]);
  });

  it('is never parsed when it is 8 MB of brackets', async () => {
    const logs = small(log('['.repeat(8 * MB)));
    const parsed = vi.spyOn(JSON, 'parse');
    expect((await ask(logs)).said).toEqual(['too-large']);
    expect(parsed).not.toHaveBeenCalled();
  });

  describe('of 50 MB', () => {
    const before = Buffer.from(log(says('a')));
    const after = Buffer.from(log(says('b')));
    const size = before.length + 50 * MB + after.length;
    const content = {
      size,
      at(from: number, to: number) {
        const part = Buffer.alloc(to - from, 'x');
        if (from < before.length) before.copy(part, 0, from);
        for (let i = 0; i < after.length; i++) {
          const place = size - after.length + i - from;
          if (place >= 0 && place < part.length) part[place] = after[i];
        }
        const end = size - after.length - 1 - from;
        if (end >= 0 && end < part.length) part[end] = 10;
        return part;
      },
    };

    it('is one note, 16 MB for each request', async () => {
      const logs = small(content);
      const first = await ask(logs);
      expect(first.said).toEqual(['b']);
      const said: string[][] = [];
      for (let { older } = first; older !== null; ) {
        const next = await ask(logs, { before: older });
        expect(read(logs)).toBeLessThanOrEqual(16 * MB + 256 * KB);
        said.push(next.said);
        older = next.older;
      }
      expect(said).toEqual([[], [], [], ['a', 'too-large']]);
    });

    it('is one note forwards too', async () => {
      const logs = small(content);
      const { newer } = await ask(logs);
      const said: string[][] = [];
      let next = {
        newer: newer!.replace(/\.\d+$/, '.0'),
        more: true,
      } as Awaited<ReturnType<typeof ask>>;
      while (next.more) {
        next = await ask(logs, { after: next.newer });
        expect(read(logs)).toBeLessThanOrEqual(16 * MB + 256 * KB);
        said.push(next.said);
      }
      expect(said).toEqual([['a'], ['too-large'], [], [], ['b']]);
      expect(next.newer).toBe(newer);
    });

    it('is no note while it is still being written, and nothing is left out after it', async () => {
      const open = (bytes: number) => log(says('a')) + 'x'.repeat(bytes);
      const logs = small(open(9 * MB));
      const first = await ask(logs);
      expect(first.said).toEqual(['a']);
      const second = await ask(logs, { after: first.newer });
      expect(second).toMatchObject({
        said: [],
        more: false,
        newer: first.newer,
      });
      logs.put(open(17 * MB));
      const third = await ask(logs, { after: first.newer });
      expect(third).toMatchObject({ said: ['too-large'], more: true });
      const fourth = await ask(logs, { after: third.newer });
      expect(fourth).toMatchObject({ said: [], more: false });
      // All of it was gone through.
      expect(await ask(logs, { after: fourth.newer })).toMatchObject({
        said: [],
      });
      expect(logs.reads).toEqual([]);
      logs.put(`${open(18 * MB)}\n${log(says('b'))}`);
      const last = await ask(logs, { after: fourth.newer });
      expect(last).toMatchObject({ said: ['b'], more: false });
    });

    it('is not now when nothing but its middle can be seen', async () => {
      const logs = small({
        size: 20 * MB,
        at: (from, to) => Buffer.alloc(to - from, 'x'),
      });
      expect(await ask(logs)).toMatchObject({
        readable: 'not-now',
        reset: false,
        because: 'not-opened',
      });
      expect(read(logs)).toBeLessThanOrEqual(16 * MB);
    });
  });
});

describe('what one answer has', () => {
  it('is 200 entries, the latest without a cursor', async () => {
    const logs = new MadeUpLogs(log(...many(500)));
    const answers = await askAll(logs);
    expect(answers.map(({ said }) => [said.length, said[0]])).toEqual([
      [200, 'say 300'],
      [200, 'say 100'],
      [100, 'say 0'],
    ]);
    expect(answers[0].said.at(-1)).toBe('say 499');
    expect(answers.map(({ reset }) => reset)).toEqual([true, false, false]);
    // Each next one goes on where the one before began.
    expect(answers[1].newer).toBe(answers[0].older);
  });

  it('is the oldest first behind a place, 700 in four requests, each once', async () => {
    const logs = new MadeUpLogs(log(says('seen')));
    const { newer } = await ask(logs);
    logs.put(log(says('seen'), ...many(700)));
    const said: string[] = [];
    const more: boolean[] = [];
    for (let after = newer; more.at(-1) !== false; ) {
      const next = await ask(logs, { after });
      expect(next.reset).toBe(false);
      said.push(...next.said);
      more.push(next.more);
      after = next.newer;
    }
    expect(more).toEqual([true, true, true, false]);
    expect(said).toEqual(Array.from({ length: 700 }, (_, i) => `say ${i}`));
  });

  it('goes through 5 MB behind a place, and says where it stopped', async () => {
    const logs = small(log(says('seen')));
    const { newer } = await ask(logs);
    const lines = Array.from({ length: 50 }, (_, i) =>
      sized(100 * KB, `n${i}`)
    );
    logs.put(log(says('seen'), ...lines));
    const first = await ask(logs, { after: newer });
    expect(first).toMatchObject({
      said: expect.arrayContaining(['n0']),
      more: true,
    });
    const said = [...first.said];
    for (let next = first; next.more; ) {
      next = await ask(logs, { after: next.newer });
      said.push(...next.said);
    }
    expect(said).toEqual(lines.map((_, i) => `n${i}`));
  });

  it('is 1 MB of text, with the latest kept', async () => {
    const half = (name: string) => `${name} ${'.'.repeat(LIMITS.said - 2)}`;
    const full = new MadeUpLogs(log(says(half('a')), says(half('b'))));
    expect((await ask(full)).said).toEqual(['a', 'b']);
    const more = new MadeUpLogs(
      log(says(half('a')), says(half('b')), says('c'))
    );
    expect((await askAll(more)).map(({ said }) => said)).toEqual([
      ['b', 'c'],
      ['a'],
    ]);
  });

  it('is a note for a line that no answer could hold', async () => {
    const parts = Array.from({ length: 201 }, () => text('x'));
    const line = ofAgent(null, { message: { content: parts } });
    const fits = ofAgent(null, { message: { content: parts.slice(1) } });
    expect((await ask(new MadeUpLogs(log(line)))).said).toEqual(['too-large']);
    expect((await ask(new MadeUpLogs(log(fits)))).said).toHaveLength(200);
    const long = text('y'.repeat(400_000));
    const large = ofAgent(null, { message: { content: [long, long, long] } });
    expect((await ask(new MadeUpLogs(log(large)))).said).toEqual(['too-large']);
  });

  it('counts the text of a call too', async () => {
    const plan = calls('ExitPlanMode', { plan: 'p'.repeat(LIMITS.whole) });
    const logs = new MadeUpLogs(log(...Array(17).fill(plan)));
    // 64 kB and its first line each.
    expect((await ask(logs)).entries).toHaveLength(15);
  });
});

describe('a place that a client has', () => {
  it('has nothing new at the end, and nothing is opened for that', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    const { newer } = await ask(logs);
    const again = await ask(logs, { after: newer });
    expect(again).toMatchObject({
      readable: 'yes',
      reset: false,
      entries: [],
      more: false,
      newer,
    });
    expect(logs.reads).toEqual([]);
    expect(logs.looked).toEqual(['one']);
  });

  it('is good for another reader of the same log, as after a restart', async () => {
    const content = log(says('a'));
    const { newer } = await ask(new MadeUpLogs(content));
    const logs = new MadeUpLogs(content + log(says('b')));
    expect(await ask(logs, { after: newer })).toMatchObject({
      reset: false,
      said: ['b'],
      older: newer,
    });
  });

  it('begins the conversation anew when it does not fit', async () => {
    const content = log(says('a'), says('b'));
    const logs = new MadeUpLogs(content);
    const { newer } = await ask(logs);
    const [digest] = newer!.split('.');
    const first = log(says('a')).length;
    const fits = async (cursor: string, direction: 'before' | 'after') =>
      !(await ask(logs, { [direction]: cursor })).reset;
    for (const direction of ['before', 'after'] as const) {
      expect(await fits(`${digest}.0`, direction)).toBe(true);
      expect(await fits(`${digest}.${first}`, direction)).toBe(true);
      expect(await fits(`${digest}.${first - 1}`, direction)).toBe(false);
      expect(await fits(`${digest}.${first + 1}`, direction)).toBe(false);
      expect(await fits(`${digest}.${content.length + 1}`, direction)).toBe(
        false
      );
      expect(await fits(`${digest}.999999999999999`, direction)).toBe(false);
      expect(await fits(`00000000.${first}`, direction)).toBe(false);
      for (const nonsense of ['', '../../x', `${digest}.1.1`, `x${digest}.0`])
        expect(await fits(nonsense, direction)).toBe(false);
    }
    const anew = await ask(logs, { after: `00000000.${first}` });
    expect(anew).toMatchObject({ said: ['a', 'b'], more: false, newer });
  });

  it('is no good for another hub, another chat or another folder', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    const { newer } = await ask(logs);
    expect(await ask(logs, { after: newer, hubId: 'x' })).toMatchObject({
      reset: true,
    });
    // `/clear`: the same session has a log with another name.
    logs.logs![`one/22222222-bbbb.jsonl`] = { content: log(says('new')) };
    expect(
      await ask(logs, { after: newer, agentId: '22222222-bbbb' })
    ).toMatchObject({ reset: true, said: ['new'] });
    // A worktree.
    const { content } = logs.logs![`one/${AGENT_ID}.jsonl`];
    logs.logs = {};
    logs.put(content, 'two');
    expect(await ask(logs, { after: newer })).toMatchObject({
      reset: true,
      said: ['a'],
    });
  });

  it('begins anew in a log that was replaced by a shorter one', async () => {
    const logs = new MadeUpLogs(log(says('a'), says('b'), says('c')));
    const { newer } = await ask(logs);
    logs.put(log(says('d')));
    expect(await ask(logs, { after: newer })).toMatchObject({
      reset: true,
      said: ['d'],
    });
  });

  it('has nothing before the beginning', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    const { newer } = await ask(logs);
    const before = newer!.replace(/\.\d+$/, '.0');
    expect(await ask(logs, { before })).toMatchObject({
      reset: false,
      said: [],
      older: null,
      newer: before,
    });
    expect(await ask(logs, { after: before })).toMatchObject({ older: null });
  });
});

describe('the log of a session', () => {
  it('is not there yet, and is looked for while the session does something', async () => {
    const logs = new MadeUpLogs();
    logs.put('', 'one');
    logs.logs = { 'one/other.jsonl': { content: '' } };
    for (let i = 0; i < 10; i++) {
      expect(await ask(logs)).toMatchObject({
        readable: 'not-yet',
        reset: true,
        entries: [],
        older: null,
        newer: null,
        because: null,
      });
      await logs.clock.pass(1000);
    }
    expect(logs.lists).toBe(5);
    logs.put(log(says('a')));
    expect(await ask(logs)).toMatchObject({ readable: 'not-yet' });
    expect(await ask(logs, { since: 'b' })).toMatchObject({ said: ['a'] });
  });

  it('is not looked for again once it was found', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    for (let i = 0; i < 5; i++) await ask(logs);
    expect(logs.lists).toBe(1);
    expect(logs.looked).toEqual(['one']);
  });

  it('is found for each session by itself, and those of long ago are forgotten', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    for (let i = 0; i < 100; i++) await ask(logs, { id: `s${i}` });
    expect(logs.lists).toBe(100);
    // The one that was asked for last stays longest.
    await ask(logs, { id: 's0' });
    expect(logs.lists).toBe(100);
    await ask(logs, { id: 'new' });
    await ask(logs, { id: 's0' });
    expect(logs.lists).toBe(101);
    await ask(logs, { id: 's1' });
    expect(logs.lists).toBe(102);
  });

  it('is none without an id that can be one', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    for (const agentId of [null, '', '../../x', 'a/b-c-d-e-f', 'x'.repeat(65)])
      expect(await ask(logs, { agentId })).toMatchObject({
        readable: 'not-yet',
        because: null,
      });
    expect([logs.lists, logs.looked]).toEqual([0, []]);
  });

  it('is never opened when it is a link, and the hub hears of it', async () => {
    const logs = new MadeUpLogs();
    logs.put(log(says('a')), 'one', { isFile: false });
    expect(await ask(logs)).toMatchObject({
      readable: 'not-yet',
      because: 'no-file',
    });
    expect(logs.reads).toEqual([]);
  });

  it('can be in none of the folders that are looked into', async () => {
    const logs = new MadeUpLogs();
    logs.logs = Object.fromEntries(
      Array.from({ length: 2001 }, (_, i) => [`f${i}/x`, { content: '' }])
    );
    expect(await ask(logs)).toMatchObject({
      readable: 'not-yet',
      because: 'too-many-folders',
    });
    logs.logs = null;
    expect(await ask(logs, { since: 'b' })).toMatchObject({ because: null });
  });

  it('is gone between the look at it and its read', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    logs.before = (what) => {
      if (what === 'read') logs.logs = {};
    };
    expect(await ask(logs)).toMatchObject({
      readable: 'not-yet',
      because: null,
    });
  });

  it('is shorter all at once, and is right the next time', async () => {
    const logs = new MadeUpLogs(log(says('a'), says('b')));
    logs.before = (what) => {
      if (what === 'read') logs.put(log(says('c')));
    };
    expect(await ask(logs)).toMatchObject({ readable: 'not-now' });
    expect(await ask(logs)).toMatchObject({ readable: 'yes', said: ['c'] });
  });

  it('cannot be opened, and is read a moment later', async () => {
    const logs = new MadeUpLogs(log(says('a')));
    for (const at of ['folders', 'look', 'read']) {
      logs.before = (what) => {
        if (what === at) throw new Error(`EBUSY: /home/${MARK}/x`);
      };
      const { part, because } = await logs.ask({ since: at });
      expect(part).toMatchObject({ readable: 'not-now', reset: false });
      expect(because).toBe('not-opened');
      expect(JSON.stringify(part)).not.toContain(MARK);
      logs.before = () => undefined;
    }
    expect((await ask(logs)).said).toEqual(['a']);
  });

  it('is not read on when nobody waits for it any more', async () => {
    const logs = small(log(...Array(9).fill(noise(256 * KB))));
    const abort = new AbortController();
    logs.before = (what) => what === 'read' && abort.abort();
    await expect(logs.ask({}, abort.signal)).rejects.toThrow();
    expect(logs.reads).toHaveLength(1);
  });
});
