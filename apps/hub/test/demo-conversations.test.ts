import * as fs from 'fs';
import {
  type ConversationEntry,
  SessionConversation,
} from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Board } from '../src/app/board';
import { Demo, FRAME_MS, framesOf } from '../src/app/demo';
import { LONG_ANSWER } from '../src/app/demo-long-answer';
import { SCENES, type Scene } from '../src/app/demo-scenes';
import { HUB, idOf } from './entities';

/** What was said in the sessions of a demo. It is read as the one of a real hub. */

const AT = '2027-01-01T12:00:00.000Z';

let board: Board;
let demo: Demo;
let clock: number;
beforeEach(() => {
  board = new Board();
  clock = Date.parse(AT);
  demo = new Demo({
    board,
    hubId: HUB,
    now: () => clock,
    later: (act, ms) => {
      // Only what the reader waits for: no frame comes by itself here.
      if (ms === 0) setImmediate(act);
      return () => undefined;
    },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

const show = (frame = 0, scene = 'open-session', at = AT) =>
  expect(demo.command({ scene, frame, at })).toEqual({ shown: true });
const placeOf = (title: string) =>
  board.all('sessions').find((session) => session.title === title)!.id;

/** One request. What it gives goes through the contract. */
async function ask(id: string, more: { before?: string; after?: string } = {}) {
  const place = { before: null, after: null, ...more };
  const part = await demo.readConversation(id, place);
  const names = { hubId: HUB, id };
  expect(SessionConversation.parse({ ...names, ...part })).toEqual({
    ...names,
    ...part,
  });
  return part;
}
/** All of it, and how many requests that took. */
async function askAll(id: string) {
  const last = await ask(id);
  let entries = last.entries;
  let count = 1;
  for (let { older } = last; older !== null; count++) {
    const next = await ask(id, { before: older });
    entries = [...next.entries, ...entries];
    older = next.older;
  }
  return { entries, count, readable: last.readable };
}
/** The calls without a result. */
const openIn = (entries: ConversationEntry[]) =>
  entries.filter(
    (entry) =>
      entry.kind === 'call' &&
      !entries.some((e) => e.kind === 'result' && e.of === entry.id)
  );

const frames = Object.entries<Scene>(SCENES).flatMap(([name, scene]) =>
  Array.from({ length: framesOf(scene) }, (_, frame) => ({ name, frame }))
);

it.each(frames)(
  'is right for every session of $name, frame $frame, and the same each time',
  async ({ name, frame }) => {
    show(frame, name);
    for (const { id } of board.all('sessions')) {
      const all = await askAll(id);
      expect(await askAll(id)).toEqual(all);
      const ids = all.entries.map((entry) => entry.id);
      expect(new Set(ids).size).toBe(ids.length);
      const times = all.entries.map(({ at }) => at!);
      expect([...times].sort()).toEqual(times);
      // Nothing is later than the frame.
      expect(times.every((at) => at <= AT)).toBe(true);
    }
  }
);

describe('the scene for an open session', () => {
  const entriesOf = async (title: string) =>
    (await askAll(placeOf(title))).entries;
  beforeEach(() => show());

  it('has a question, with the text before it', async () => {
    const entries = await entriesOf('Move the build to workspaces');
    expect(entries.at(-2)).toMatchObject({ kind: 'said', by: 'agent' });
    expect(openIn(entries)).toMatchObject([
      {
        does: 'ask',
        questions: [
          {
            choices: [
              { description: expect.any(String) },
              { description: expect.any(String) },
            ],
          },
        ],
      },
    ]);
    const files = entries.filter((e) => e.kind === 'call' && e.does === 'read');
    expect(files).toHaveLength(12);
    expect(files[0]).toMatchObject({ about: 'package.json' });
  });

  it('has waits of which the log does not know for what', async () => {
    for (const title of ['Empty states for search', 'Fix the flaky sync test'])
      expect(openIn(await entriesOf(title)), title).toEqual([]);
  });

  it('has a command of three lines, a plan, and three calls of one answer', async () => {
    const [command] = openIn(await entriesOf('Rate limit headers'));
    expect(command).toMatchObject({
      about: '# make the recorded answers again',
    });
    expect((command as { whole: string }).whole.split('\n')).toHaveLength(3);
    const [plan] = openIn(await entriesOf('Cache the downloads'));
    expect(plan).toMatchObject({ does: 'plan', whole: expect.any(String) });
    expect(openIn(await entriesOf('Undo after a merge'))).toHaveLength(3);
  });

  it('has a very long answer, which is cut nowhere', async () => {
    const last = (await entriesOf('Tables overflow the page')).at(-1);
    expect(last).toMatchObject({ kind: 'said', text: LONG_ANSWER, cut: 0 });
    expect(LONG_ANSWER.length).toBeGreaterThanOrEqual(40_000);
    for (const form of [
      '\n## ',
      '\n### ',
      '\n   - ',
      '\n       - ',
      '\n1. ',
      '\n> ',
      '\n---\n',
      '```ts',
      '|--:|',
      '**',
    ])
      expect(LONG_ANSWER, form).toContain(form);
    expect(LONG_ANSWER.split('\n').some((line) => line.length > 300)).toBe(
      true
    );
    // Nothing is there twice only to make it longer.
    const blocks = LONG_ANSWER.split('\n\n').filter(
      ({ length }) => length > 80
    );
    expect(new Set(blocks).size).toBe(blocks.length);
  });

  it('has more entries than one answer holds', async () => {
    const id = placeOf('Metrics for the queue');
    const { entries, count } = await askAll(id);
    expect(entries.length).toBeGreaterThanOrEqual(300);
    expect(count).toBe(2);
    expect((await ask(id)).entries).toHaveLength(200);
  });

  it('has a turn that failed, one that the user stopped, and one of each other kind', async () => {
    expect((await entriesOf('Crash on cold start')).at(-1)).toMatchObject({
      kind: 'said',
      failed: true,
    });
    const kinds = (await entriesOf('Metrics for the queue')).map((entry) =>
      entry.kind === 'note' ? entry.is : entry.kind
    );
    expect(new Set(kinds)).toEqual(
      new Set(['said', 'call', 'result', 'interrupted'])
    );
  });

  it('has one that nobody can read, and one without a word', async () => {
    expect(await ask(placeOf('Keyboard shortcuts'))).toMatchObject({
      readable: 'no-conversation',
    });
    expect(await ask(placeOf('Clean up old queues'))).toMatchObject({
      readable: 'not-yet',
    });
    expect(await ask(idOf(99))).toMatchObject({ readable: 'no-conversation' });
  });

  it('has hostile text, which is sent as text and cannot turn around', async () => {
    const { entries } = await ask(placeOf('Themes that people have sent'));
    const text = JSON.stringify(entries);
    for (const part of [
      '<script>',
      'javascript:alert',
      'https://picture.example',
      '- level 50',
      '[ Allow ]',
    ])
      expect(text).toContain(part);
    expect(text).not.toMatch(/[\u202e\u2066\u2069]/);
    expect(text).not.toContain('\\u001b');
    expect(text).toContain('\ufffdgnp.exe');
    const said = entries.flatMap((e) => (e.kind === 'said' ? e.text : []));
    expect(said.some((one) => /\S{100000}/.test(one))).toBe(true);
    expect(said.some((one) => one.split('`x`').length === 20_001)).toBe(true);
  });
});

describe('a later frame', () => {
  it('adds a step, and nothing else does', async () => {
    show(0);
    const id = placeOf('Metrics for the queue');
    const { newer } = await ask(id);
    clock += 60 * FRAME_MS;
    expect(await ask(id, { after: newer! })).toMatchObject({
      reset: false,
      entries: [],
      newer,
    });
    // As somebody who sets it by hand does: at the same time of the day.
    show(1, 'open-session', new Date(Date.parse(AT) + FRAME_MS).toISOString());
    const next = await ask(id, { after: newer! });
    expect(next).toMatchObject({
      reset: false,
      entries: [{ kind: 'call', about: 'npm run docs:build' }],
      more: false,
    });
    show(2);
    const rest = await ask(id, { after: next.newer! });
    expect(rest.entries.map(({ kind }) => kind)).toEqual([
      'result',
      'call',
      'result',
      'call',
    ]);
    show(4);
    const all = (await askAll(id)).entries;
    expect(openIn(all)).toEqual([]);
    expect(all.at(-1)).toMatchObject({ kind: 'said', by: 'agent' });
  });

  it('has a wait that begins, and one that is done', () => {
    show(2);
    const id = placeOf('Keyboard shortcuts');
    const statusOf = (one: string) =>
      board.all('sessions').find((session) => session.id === one)?.status;
    expect(statusOf(id)).toBe('working');
    show(3);
    expect(statusOf(id)).toBe('awaiting-input');
  });

  it('is begun anew when the scene is at its beginning again', async () => {
    show(4);
    const id = placeOf('Metrics for the queue');
    const { newer } = await ask(id);
    show(0);
    expect(await ask(id, { after: newer! })).toMatchObject({ reset: true });
  });
});

it('has nothing before a scene is shown', async () => {
  expect(await ask(idOf(1))).toMatchObject({ readable: 'no-conversation' });
});

it('opens no file and no folder', async () => {
  const opened = (['open', 'readdir', 'lstat', 'readFile'] as const).map(
    (name) => vi.spyOn(fs.promises, name)
  );
  show();
  for (const { id } of board.all('sessions')) await askAll(id);
  for (const spy of opened) expect(spy).not.toHaveBeenCalled();
});
