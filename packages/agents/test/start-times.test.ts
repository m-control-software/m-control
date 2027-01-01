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

describe('two questions at once', () => {
  it('are both answered, one after the other', async () => {
    const h = helper();
    await h.ready();
    const first = h.ask(12, 13);
    const second = h.ask(13, 14);
    const third = h.ask(15);
    expect(h.last().asked).toEqual(['12', '13']);
    await h.clock.pass(100);
    h.last().says(`12 ${START}`, `13 ${START}`);
    await h.clock.pass(0);
    expect(first).toEqual({
      answer: [
        [12, START],
        [13, START],
      ],
      after: 100,
    });
    expect(second.answer).toBeNull();
    expect(h.last().asked).toEqual(['12', '13', '13', '14']);
    h.last().says(`13 ${LATER}`, '14 ');
    await h.clock.pass(0);
    expect(second.answer).toEqual([
      [13, LATER],
      [14, null],
    ]);
    h.last().says(`15 ${START}`);
    await h.clock.pass(0);
    expect(third.answer).toEqual([[15, START]]);
    expect(h.words()).toEqual(['ready']);
  });

  it('wait 2 s in all, for the turn and the answer', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    await h.clock.pass(500);
    const second = h.ask(13);
    await h.clock.pass(1400);
    h.last().says(`12 ${START}`);
    expect(h.last().asked).toEqual(['12', '13']);
    await h.clock.pass(599);
    expect(second.answer).toBeNull();
    await h.clock.pass(1);
    expect(second).toEqual({ answer: [], after: 2000 });
    // It is late, and for nobody.
    h.last().says(`13 ${START}`);
    expect(h.words()).toEqual(['ready']);
  });

  it('are not asked for somebody who has given up', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    const second = h.ask(13);
    const third = h.ask(14);
    await h.clock.pass(2000);
    expect(second).toEqual({ answer: [], after: 2000 });
    expect(third).toEqual({ answer: [], after: 2000 });
    await h.clock.pass(1000);
    h.last().says(`12 ${START}`);
    await h.clock.pass(0);
    expect(h.last().asked).toEqual(['12']);
    const next = h.ask(13);
    h.last().says(`13 ${LATER}`);
    await h.clock.pass(0);
    expect(next.answer).toEqual([[13, LATER]]);
    expect(h.words()).toEqual(['ready']);
  });

  it('do not take what comes with an answer for the next one', async () => {
    const h = helper();
    await h.ready();
    h.ask(12);
    const second = h.ask(13);
    // Nobody has asked for 13 yet.
    h.last().says(`12 ${START}`, `13 ${LATER}`);
    await h.clock.pass(0);
    expect(second.answer).toEqual([]);
    expect(h.words()).toEqual(['ready', 'nonsense']);
  });

  it('wait for nothing while the helper starts', async () => {
    const h = helper();
    const all = [h.ask(12), h.ask(13), h.ask(14)];
    await h.clock.pass(0);
    for (const question of all)
      expect(question).toEqual({ answer: [], after: 0 });
    h.last().says(`${HUB_PID} ${START}`);
    expect(h.last().asked).toEqual([String(HUB_PID)]);
  });

  it.each([
    ['fails', (h: ReturnType<typeof helper>) => h.last().on.gone('ended')],
    ['is stopped', (h: ReturnType<typeof helper>) => h.times.stop()],
  ])('all go on when the helper %s', async (_what, end) => {
    const h = helper();
    await h.ready();
    const all = [h.ask(12), h.ask(13), h.ask(14)];
    await h.clock.pass(10);
    end(h);
    await h.clock.pass(0);
    for (const question of all)
      expect(question).toEqual({ answer: [], after: 10 });
    expect(h.clock.waiting).toBe(0);
    expect(h.last().asked).toEqual(['12']);
  });
});

/**
 * Three profiles ask whenever they like, and the helper is as slow as it likes. Each answer has the
 * number of its question in its time, so one that went to somebody else shows.
 */
describe('three who ask, in random order', () => {
  const SEEDS = 40;
  const STEPS = 300;
  /** Repeatable. */
  const randomOf = (seed: number) => () => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed / 2_147_483_647;
  };

  it.each(Array.from({ length: SEEDS }, (_, i) => i + 1))(
    'seed %i',
    async (seed) => {
      const random = randomOf(seed * 7919);
      const below = (n: number) => Math.floor(random() * n);
      const h = helper();
      await h.ready();
      let now = 0;
      let isSilentSince = 0;
      /** When each line was asked. The time that it gets says so. */
      const timeOf = (at: number) => String(BigInt(START) + BigInt(at));
      const askedAt: number[] = [];
      const open: ({ at: number; of: ReturnType<typeof h.ask> } | null)[] = [
        null,
        null,
        null,
      ];
      let answered = 0;
      const look = (step: number) => {
        // What was written since the last look was asked at this moment.
        while (askedAt.length < h.last().asked.length) askedAt.push(now);
        open.forEach((question, who) => {
          if (!question || question.of.answer === null) return;
          const { at, of } = question;
          expect(of.after, `step ${step}`).toBeLessThanOrEqual(2000);
          for (const [pid, time] of of.answer ?? []) {
            expect(pid % 3, `step ${step}`).toBe(who);
            // Never older than the question.
            expect(
              BigInt(time as string) >= BigInt(timeOf(at)),
              `step ${step}`
            ).toBe(true);
            answered += 1;
          }
          open[who] = null;
        });
      };
      for (let step = 0; step < STEPS; step++) {
        const who = below(3);
        // Each profile has one read at a time, with processes of its own.
        if (open[who] === null && random() < 0.5) {
          const pids = Array.from({ length: 1 + below(3) }, (_, i) => i);
          const own = pids.map((i) => 3 * (i + 1) + who);
          open[who] = { at: now, of: h.ask(...own) };
        }
        look(step);
        const isDue = now - isSilentSince > 6000;
        const owed = askedAt.length;
        if (owed > 0 && (isDue || random() < 0.4)) {
          const count = isDue ? owed : 1 + below(owed);
          const lines = h
            .last()
            .asked.splice(0, count)
            .map((pid, i) => `${pid} ${timeOf(askedAt[i])}`);
          askedAt.splice(0, count);
          h.last().says(...lines);
          isSilentSince = now;
        }
        if (owed === 0) isSilentSince = now;
        look(step);
        const ms = random() < 0.2 ? below(3000) : below(300);
        await h.clock.pass(ms);
        now += ms;
        look(step);
      }
      expect(h.words()).toEqual(['ready']);
      expect(answered).toBeGreaterThan(20);
    }
  );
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
