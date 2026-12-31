import { describe, expect, it } from 'vitest';
import {
  type Child,
  type ChildEvents,
  type StartChild,
  StartTimes,
  type StartTimesNotice,
} from '../src/start-times';
import { FakeClock } from './fake-clock';
import { LATER, START } from './readings';

const HUB_PID = 4000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;

/** A helper that is made up. It answers when the test says so. */
class FakeChild implements Child {
  readonly pid = 77;
  asked: string[] = [];
  isEnded = false;
  constructor(readonly on: ChildEvents) {}
  write(text: string): void {
    this.asked.push(...text.split('\n').filter(Boolean));
  }
  end(): void {
    this.isEnded = true;
  }
  says(...lines: string[]): void {
    this.on.text(lines.map((line) => `${line}\r\n`).join(''));
  }
}

function helper(change: { start?: StartChild } = {}) {
  const clock = new FakeClock();
  const children: FakeChild[] = [];
  const told: StartTimesNotice[] = [];
  const times = new StartTimes({
    ownPid: HUB_PID,
    clock,
    start: (on) => {
      const child = new FakeChild(on);
      children.push(child);
      return child;
    },
    onNotice: (notice) => told.push(notice),
    ...change,
  });
  const last = () => children[children.length - 1];
  /** The answer, once there is one. */
  const ask = (...pids: number[]) => {
    const question = {
      answer: null as null | [number, string | null][],
      after: -1,
    };
    const began = clock.elapsed();
    void times.started(pids).then((map) => {
      question.answer = [...map];
      question.after = clock.elapsed() - began;
    });
    return question;
  };
  return {
    clock,
    children,
    told,
    times,
    last,
    ask,
    words: () => told.map((n) => n.is),
    /** Started, and it has answered for the hub. */
    ready: async () => {
      ask(12);
      last().says(`${HUB_PID} ${START}`);
      last().asked = [];
      await clock.pass(0);
    },
  };
}

describe('the first question', () => {
  it('starts the helper, and nothing before it does', async () => {
    const h = helper();
    await h.clock.pass(MINUTE);
    expect(h.children).toHaveLength(0);
    expect(h.times.isStarting()).toBe(true);
    h.ask();
    expect(h.children).toHaveLength(0);
    h.ask(12);
    expect(h.children).toHaveLength(1);
  });

  it('waits for nothing, and asks for the hub itself only', async () => {
    const h = helper();
    const first = h.ask(12, 13);
    await h.clock.pass(0);
    expect(first).toEqual({ answer: [], after: 0 });
    const second = h.ask(12, 13);
    await h.clock.pass(59 * SECOND);
    expect(second.answer).toEqual([]);
    expect(h.children).toHaveLength(1);
    expect(h.last().asked).toEqual([String(HUB_PID)]);
    expect(h.times.isStarting()).toBe(true);
    expect(h.told).toEqual([]);
  });

  it('is answered with a time of the system: then it is ready, and says so once', async () => {
    const h = helper();
    await h.ready();
    expect(h.told).toEqual([{ is: 'ready', pid: 77 }]);
    expect(h.times.isStarting()).toBe(false);
    h.ask(12);
    h.last().says(`12 ${START}`);
    await h.clock.pass(MINUTE);
    expect(h.words()).toEqual(['ready']);
  });

  it.each(['', '57033', LATER.slice(1)])(
    'is answered with "%s": it cannot read start times',
    async (answer) => {
      const h = helper();
      h.ask(12);
      h.last().says(`${HUB_PID} ${answer}`);
      await h.clock.pass(0);
      expect(h.told).toEqual([{ is: 'nonsense' }]);
      expect(h.last().isEnded).toBe(true);
      expect(h.times.isStarting()).toBe(false);
    }
  );

  it('is not answered within a minute: it is silent', async () => {
    const h = helper();
    h.ask(12);
    await h.clock.pass(MINUTE - 1);
    expect(h.told).toEqual([]);
    await h.clock.pass(1);
    expect(h.told).toEqual([{ is: 'silent' }]);
    expect(h.last().isEnded).toBe(true);
  });
});

describe('a question to a helper that is ready', () => {
  it('has one line for each process, and is over with the last answer', async () => {
    const h = helper();
    await h.ready();
    const question = h.ask(12, 13, 14);
    expect(h.last().asked).toEqual(['12', '13', '14']);
    await h.clock.pass(100);
    h.last().says(`12 ${START}`, '13 ');
    await h.clock.pass(0);
    expect(question.answer).toBeNull();
    h.last().says(`14 ${LATER}`);
    await h.clock.pass(0);
    expect(question.answer).toEqual([
      [12, START],
      [13, null],
      [14, LATER],
    ]);
    expect(question.after).toBe(100);
  });

  it('is understood in pieces, with both ends of a line', async () => {
    const h = helper();
    await h.ready();
    const question = h.ask(12, 13);
    const text = `12 ${START}\n13 ${LATER}\r\n`;
    for (const letter of text) h.last().on.text(letter);
    await h.clock.pass(0);
    expect(question.answer).toEqual([
      [12, START],
      [13, LATER],
    ]);
  });

  it('asks nothing for nobody', async () => {
    const h = helper();
    await h.ready();
    const question = h.ask();
    await h.clock.pass(0);
    expect(question.answer).toEqual([]);
    expect(h.last().asked).toEqual([]);
  });

  it('waits 2 s, and then has what was said by then', async () => {
    const h = helper();
    await h.ready();
    const question = h.ask(12, 13);
    h.last().says(`12 ${START}`);
    await h.clock.pass(1999);
    expect(question.answer).toBeNull();
    await h.clock.pass(1);
    expect(question.answer).toEqual([[12, START]]);
    expect(h.last().isEnded).toBe(false);
  });

  it('is never answered with what was late for an earlier one', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    await h.clock.pass(2500);
    // The process has another start time by now, but the first answer is still to come.
    const second = h.ask(12);
    await h.clock.pass(0);
    expect(second).toEqual({ answer: [], after: 0 });
    expect(h.last().asked).toEqual(['12']);
    await h.clock.pass(500);
    h.last().says(`12 ${START}`);
    const third = h.ask(12);
    expect(h.last().asked).toEqual(['12', '12']);
    await h.clock.pass(10);
    expect(third.answer).toBeNull();
    h.last().says(`12 ${LATER}`);
    await h.clock.pass(0);
    expect(third.answer).toEqual([[12, LATER]]);
    expect(h.words()).toEqual(['ready']);
  });

  it('is not cut short by the limit of an earlier one', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    await h.clock.pass(1500);
    h.last().says(`12 ${START}`);
    const second = h.ask(12);
    await h.clock.pass(1999);
    expect(second.answer).toBeNull();
    await h.clock.pass(1);
    expect(second.answer).toEqual([]);
  });

  it.each([
    ['another process than the next one', `13 ${START}`],
    ['no process', `x ${START}`],
    ['something before it', `x12 ${START}`],
    ['no time', '12 zebra'],
    ['more than a time', `12 ${START} zebra`],
    ['a PID that is too long', `12345678901 ${START}`],
    ['a time that is too long', `12 ${'1'.repeat(21)}`],
    ['an empty line', ''],
    ['100 characters', '1'.repeat(100)],
  ])('is over at once with %s: nonsense', async (_what, line) => {
    const h = helper();
    await h.ready();
    const question = h.ask(12, 13);
    h.last().says(line, `13 ${START}`);
    await h.clock.pass(0);
    expect(question).toEqual({ answer: [], after: 0 });
    expect(h.told).toEqual([{ is: 'ready', pid: 77 }, { is: 'nonsense' }]);
    expect(h.last().isEnded).toBe(true);
  });

  it('takes no line without an end that is longer than any answer', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    h.last().on.text('1'.repeat(64));
    expect(h.words()).toEqual(['ready']);
    h.last().on.text('1');
    expect(h.words()).toEqual(['ready', 'nonsense']);
  });

  it('nobody has asked anything, and it speaks: nonsense', async () => {
    const h = helper();
    await h.ready();
    h.last().says(`12 ${START}`);
    expect(h.words()).toEqual(['ready', 'nonsense']);
  });
});

describe('the life of the helper', () => {
  it('ends after 10 s without an answer that was due', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    await h.clock.pass(10 * SECOND - 1);
    expect(h.last().isEnded).toBe(false);
    await h.clock.pass(1);
    expect(h.last().isEnded).toBe(true);
    expect(h.words()).toEqual(['ready', 'silent']);
  });

  it('is not silent while it answers one after the other', async () => {
    const h = helper();
    await h.ready();
    h.ask(12, 13);
    await h.clock.pass(9 * SECOND);
    h.last().says(`12 ${START}`);
    await h.clock.pass(9 * SECOND);
    h.last().says(`13 ${START}`);
    await h.clock.pass(MINUTE);
    expect(h.words()).toEqual(['ready']);
  });

  it('is not silent because the hub was busy, or the machine slept', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    h.clock.busy(30 * SECOND);
    // The timer that was due runs first, and then what was there all the time.
    await h.clock.pass(0);
    h.last().says(`12 ${START}`);
    await h.clock.pass(MINUTE);
    expect(h.words()).toEqual(['ready']);
  });

  it('is started again with the next question, a minute after the last start', async () => {
    const h = helper();
    await h.ready();
    await h.clock.pass(20 * SECOND);
    const open = h.ask(12);
    h.last().on.gone('ended');
    await h.clock.pass(0);
    expect(open.answer).toEqual([]);
    expect(h.told[1]).toEqual({ is: 'ended' });
    expect(h.times.isStarting()).toBe(false);

    await h.clock.pass(40 * SECOND - 1);
    const early = h.ask(12);
    await h.clock.pass(0);
    expect(early).toEqual({ answer: [], after: 0 });
    expect(h.children).toHaveLength(1);
    await h.clock.pass(1);
    expect(h.children).toHaveLength(1);
    h.ask(12);
    expect(h.children).toHaveLength(2);
    h.last().says(`${HUB_PID} ${START}`);
    expect(h.words()).toEqual(['ready', 'ended', 'ready']);
  });

  it('hears nothing any more from one that it has ended', async () => {
    const h = helper();
    await h.ready();
    const [first] = h.children;
    first.says('zebra');
    first.says('zebra');
    first.on.gone('ended');
    expect(h.words()).toEqual(['ready', 'nonsense']);
    await h.clock.pass(MINUTE);
    h.ask(12);
    first.says(`${HUB_PID} ${START}`);
    first.on.gone('ended');
    expect(h.words()).toEqual(['ready', 'nonsense']);
    expect(h.last().isEnded).toBe(false);
  });

  it('cannot start: by a word of the system, and by an error', async () => {
    const h = helper();
    h.ask(12);
    h.last().on.gone('not-started');
    expect(h.told).toEqual([{ is: 'not-started' }]);

    const thrown = helper({
      start: () => {
        throw new Error('zebra');
      },
    });
    const question = thrown.ask(12);
    await thrown.clock.pass(0);
    expect(question.answer).toEqual([]);
    expect(thrown.told).toEqual([{ is: 'not-started' }]);
  });

  it('cannot start, and says so before there is a child', async () => {
    let child: FakeChild | undefined;
    const h = helper({
      start: (on) => {
        on.gone('not-started');
        return (child = new FakeChild(on));
      },
    });
    h.ask(12);
    expect(h.told).toEqual([{ is: 'not-started' }]);
    expect(child).toMatchObject({ isEnded: true, asked: [] });
  });

  const askForMinutes = async (
    h: ReturnType<typeof helper>,
    minutes: number,
    live = (child: FakeChild) => child.on.gone('ended')
  ) => {
    for (let second = 0; second < minutes * 60; second++) {
      const before = h.children.length;
      h.ask(12);
      if (h.children.length > before) live(h.last());
      await h.clock.pass(SECOND);
    }
  };

  it('is given up after five failures in a row, and says so once', async () => {
    const h = helper();
    await askForMinutes(h, 4);
    expect(h.children).toHaveLength(4);
    await askForMinutes(h, 56);
    expect(h.children).toHaveLength(5);
    expect(h.words()).toEqual([...Array(5).fill('ended'), 'given-up']);
    expect(h.times.isStarting()).toBe(false);
  });

  it('is given up too when each one answers for the hub and then ends', async () => {
    const h = helper();
    // The computer runs since yesterday.
    await h.clock.pass(24 * 60 * MINUTE);
    await askForMinutes(h, 60, (child) => {
      child.says(`${HUB_PID} ${START}`);
      child.on.gone('ended');
    });
    expect(h.children).toHaveLength(5);
  });

  it('is not given up when one of them has worked for ten minutes', async () => {
    const h = helper();
    await askForMinutes(h, 4);
    h.ask(12);
    h.last().says(`${HUB_PID} ${START}`);
    await h.clock.pass(10 * MINUTE);
    h.last().on.gone('ended');
    expect(h.children).toHaveLength(5);
    // Its own end is the first of a new row.
    await askForMinutes(h, 3);
    expect(h.children).toHaveLength(8);
    expect(h.words()).not.toContain('given-up');
    await askForMinutes(h, 10);
    expect(h.children).toHaveLength(9);
    expect(h.words().at(-1)).toBe('given-up');
  });

  it('is one process for an hour of questions', async () => {
    const h = helper();
    await h.ready();
    for (let second = 0; second < 3600; second++) {
      h.ask(...Array.from({ length: 20 }, (_, i) => i + 1));
      h.last().says(...h.last().asked.map((pid) => `${pid} ${START}`));
      h.last().asked = [];
      await h.clock.pass(SECOND);
    }
    expect(h.children).toHaveLength(1);
    expect(h.words()).toEqual(['ready']);
  });

  it('stops for good: it is ended, and nobody waits', async () => {
    const h = helper();
    await h.ready();
    const open = h.ask(12);
    h.times.stop();
    expect(h.last().isEnded).toBe(true);
    await h.clock.pass(0);
    expect(open).toEqual({ answer: [], after: 0 });
    expect(h.clock.waiting).toBe(0);
    h.last().on.gone('ended');
    h.ask(12);
    await h.clock.pass(2 * MINUTE);
    h.ask(12);
    expect(h.children).toHaveLength(1);
    expect(h.words()).toEqual(['ready']);
  });

  it('stops before it was started, and while it starts', async () => {
    const h = helper();
    h.times.stop();
    h.ask(12);
    expect(h.children).toHaveLength(0);
    expect(h.times.isStarting()).toBe(false);

    const starting = helper();
    starting.ask(12);
    starting.times.stop();
    expect(starting.last().isEnded).toBe(true);
    expect(starting.clock.waiting).toBe(0);
  });
});
