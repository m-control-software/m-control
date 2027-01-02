import { describe, expect, it } from 'vitest';
import { MadeUp } from './made-up-files';

/** How the last turn ended, from the session file and the end of the log together. */

const SECOND = 1000;
const ID = 'chat-one';
const OTHER = 'chat-two';
const PID = 12;

/** One session in a terminal, over time. Every read is at a full second. */
class Chat extends MadeUp {
  private readonly began = this.clock.wall();
  private w!: ReturnType<MadeUp['watched']>;
  private file: Record<string, unknown> = {
    sessionId: ID,
    startedAt: this.began - 3600 * SECOND,
  };

  /** In ms since the first read. */
  get now() {
    return this.clock.wall() - this.began;
  }
  /** What the tile says at every read until then. */
  async until(ms: number): Promise<string[]> {
    const seen: string[] = [];
    while (this.now < ms) {
      const next = Math.min(
        ms,
        Math.floor(this.now / SECOND) * SECOND + SECOND
      );
      const [tile] = await this.w.after(next - this.now);
      if (next % SECOND === 0) seen.push(tile);
    }
    return seen;
  }
  get tile() {
    const [session] = this.w.sources.sessions();
    const { status, statusSince } = session;
    return [status, Date.parse(statusSince ?? '') - this.began];
  }
  /** Of every session, also of one that has ended. */
  get tiles() {
    return this.w.sources.sessions().map(({ status }) => status);
  }
  async first(): Promise<string> {
    this.w = this.watched();
    return (await this.w.after(0))[0];
  }

  /** What Claude Code writes into the session file now. */
  says(status?: string, change: Record<string, unknown> = {}): this {
    this.file = {
      ...this.file,
      status,
      waitingFor: undefined,
      statusUpdatedAt: this.clock.wall(),
      ...change,
    };
    this.session(PID, this.file);
    return this;
  }
  opensDialog(): this {
    return this.says('waiting', { waitingFor: 'dialog open' });
  }
  calls(change = {}): this {
    return this.writes('assistant', 'tool_use', change);
  }
  fails(change = {}): this {
    return this.writes('assistant', 'stop_sequence', {
      isApiErrorMessage: true,
      ...change,
    });
  }
  prompts(): this {
    return this.says('busy', { promptedAt: this.clock.wall() - 5 }).writes(
      'user'
    );
  }

  /** One line more in its log. */
  writes(
    type: string,
    stop_reason?: string,
    { ago = 0, id = ID, ...change }: Record<string, unknown> = {}
  ): this {
    const time = new Date(this.clock.wall() - (ago as number)).toISOString();
    const line = JSON.stringify({
      type,
      timestamp: time,
      message: { stop_reason, content: 'zebra' },
      ...change,
    });
    this.logs[id as string] = `${this.logs[id as string] ?? ''}${line}\n`;
    return this;
  }
  answers(change = {}): this {
    return this.writes('assistant', 'end_turn', change);
  }
  /** An answer of a minute ago. */
  answered(change = {}): this {
    return this.writes('user', undefined, { ago: 61_000, ...change }).answers({
      ago: 60_000,
      ...change,
    });
  }
}

describe('a turn that ends by itself', () => {
  it('leaves a result, since the time of the answer', async () => {
    const chat = new Chat().answered().says('idle');
    expect(await chat.first()).toBe('idle');
    await chat.until(200);
    chat.prompts();
    expect(await chat.until(2500)).toEqual(['working', 'working']);
    chat.answers();
    await chat.until(2520);
    chat.says('idle');
    expect(await chat.until(5000)).toEqual(['done', 'done', 'done']);
    expect(chat.tile).toEqual(['done', 2500]);
  });

  it('leaves one when no read saw it run, and when the hub saw only its middle', async () => {
    const short = new Chat().answered().says('idle');
    await short.first();
    await short.until(100);
    short.prompts();
    await short.until(700);
    short.answers().says('idle');
    expect(await short.until(1000)).toEqual(['done']);

    const long = new Chat().prompts();
    expect(await long.first()).toBe('working');
    await long.until(500);
    long.answers().says('idle');
    expect(await long.until(1000)).toEqual(['done']);
  });

  it('leaves one in a new session, whose log is not there before the first prompt', async () => {
    const chat = new Chat().says('idle');
    expect(await chat.first()).toBe('idle');
    await chat.until(2100);
    chat.prompts();
    await chat.until(2200);
    // Short, and its log is later than that.
    chat.answers().says('idle');
    const log = chat.logs[ID];
    delete chat.logs[ID];
    expect(await chat.until(3000)).toEqual(['idle']);
    chat.logs[ID] = log;
    expect(await chat.until(4000)).toEqual(['done']);
    expect(chat.logsNotRead).toEqual([]);
  });

  it('is idle until the log has the answer', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(950);
    chat.says('idle');
    expect(await chat.until(1100)).toEqual(['idle']);
    chat.answers({ ago: 170 });
    expect(await chat.until(2000)).toEqual(['done']);
    expect(chat.tile).toEqual(['done', 930]);
  });

  it('has its result until the next prompt', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('idle');
    expect(new Set(await chat.until(60_000))).toEqual(new Set(['done']));
    // The prompt is in the file some ms before the status is.
    chat.says('idle', {
      promptedAt: chat.clock.wall() + 400,
      statusUpdatedAt: chat.clock.wall() - 59_480,
    });
    expect(await chat.until(61_000)).toEqual(['idle']);
    chat.says('busy');
    expect(await chat.until(62_000)).toEqual(['working']);
  });
});

describe('an answer that is old', () => {
  it('is no result when the hub starts', async () => {
    const chat = new Chat().answered().says('idle');
    expect(await chat.first()).toBe('idle');
    expect(await chat.until(3000)).toEqual(['idle', 'idle', 'idle']);
  });

  it.each([
    ['is not there', undefined],
    ['cannot be opened', () => Promise.reject(new Error('EBUSY zebra'))],
  ])('is none when its log %s at the first look', async (_what, log) => {
    const chat = new Chat().answered().says('idle');
    const text = chat.logs[ID];
    if (log) chat.logs[ID] = log;
    else delete chat.logs[ID];
    expect(await chat.first()).toBe('idle');
    chat.logs[ID] = text;
    expect(new Set(await chat.until(7000))).toEqual(new Set(['idle']));
    expect(chat.logsRead.length).toBeGreaterThan(0);
  });

  it('is one when it came right after the first look', async () => {
    for (const [ms, tile] of [
      [0, 'idle'],
      [1, 'done'],
    ] as const) {
      const chat = new Chat().says('idle');
      await chat.first();
      await chat.until(ms);
      chat.answers();
      expect(await chat.until(1000)).toEqual([tile]);
    }
  });

  it('is none when its log cannot be opened for one read, later', async () => {
    const chat = new Chat().answered().says('idle');
    const text = chat.logs[ID];
    await chat.first();
    await chat.until(1000);
    chat.logs[ID] = () => Promise.reject(new Error('EBUSY zebra'));
    expect(await chat.until(2000)).toEqual(['idle']);
    chat.logs[ID] = text;
    expect(await chat.until(4000)).toEqual(['idle', 'idle']);
    // The next one is a result as ever.
    chat.prompts();
    await chat.until(4500);
    chat.answers().says('idle');
    expect(await chat.until(5000)).toEqual(['done']);
  });

  it('does not come back after Esc before the first word', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('idle');
    expect(await chat.until(2100)).toEqual(['done', 'done']);
    // Without the line of the prompt, which can be late too.
    chat.says('busy', { promptedAt: chat.clock.wall() });
    await chat.until(2400);
    chat.says('idle');
    expect(await chat.until(3500)).toEqual(['idle']);
    chat.writes('user', undefined, { ago: 1390 });
    expect(await chat.until(5000)).toEqual(['idle', 'idle']);
  });

  it('is none in the same process, with /resume', async () => {
    const chat = new Chat().says('idle').answered({ id: OTHER });
    await chat.first();
    await chat.until(500);
    chat.says('idle', {
      sessionId: OTHER,
      sessionSince: chat.clock.wall(),
    });
    expect(await chat.until(3000)).toEqual(['idle', 'idle', 'idle']);
  });

  it('is none in a new process, also when a read comes before its status', async () => {
    const chat = new Chat().answered();
    chat.says(undefined, { startedAt: chat.clock.wall() });
    expect(await chat.first()).toBe('starting');
    chat.says('idle');
    expect(await chat.until(2000)).toEqual(['idle', 'idle']);
  });

  it('does not come back after /compact, whose lines are late', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('idle');
    expect(await chat.until(1100)).toEqual(['done']);
    // No prompt: only the status says that something ran.
    chat.says('busy');
    expect(await chat.until(2950)).toEqual(['working']);
    chat.says('idle');
    expect(await chat.until(3000)).toEqual(['idle']);
    chat.writes('user', undefined, { isCompactSummary: true });
    expect(await chat.until(4000)).toEqual(['idle']);
  });

  it('goes with the chat, after /clear', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('idle');
    expect(await chat.until(1000)).toEqual(['done']);
    chat.says('idle', { sessionId: OTHER, sessionSince: chat.clock.wall() });
    expect(await chat.until(2000)).toEqual(['idle']);
    chat.writes('user', undefined, { id: OTHER });
    expect(await chat.until(3000)).toEqual(['idle']);
  });

  it('is none of the next process that gets this PID', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    chat.answers();
    const LATER = '134115300000000000';
    chat.running[PID] = LATER;
    chat.says('idle', { procStart: LATER });
    chat.running[PID] = LATER;
    expect(await chat.until(2000)).toEqual(['ended', 'ended']);
    expect(chat.tiles).toEqual(['ended', 'idle']);
  });
});

describe('a turn that ends with an error', () => {
  it('has failed since then, until the next turn', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.fails();
    await chat.until(520);
    chat.says('idle');
    expect(await chat.until(3000)).toEqual(['failed', 'failed', 'failed']);
    expect(chat.tile).toEqual(['failed', 500]);
    chat.prompts();
    expect(await chat.until(4000)).toEqual(['working']);
    chat.answers().says('idle');
    expect(await chat.until(5000)).toEqual(['done']);
  });

  it('is an answer that was cut, after three more tries', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    for (let ms = 1000; ms <= 3000; ms += 1000) {
      chat.writes('assistant', 'max_tokens');
      chat.writes('user', undefined, { isMeta: true });
      expect(await chat.until(ms)).toEqual(['working']);
    }
    chat.writes('assistant', 'max_tokens').fails().says('idle');
    expect(await chat.until(4000)).toEqual(['failed']);
  });

  it('is told after a start of the hub too, also when its log cannot be opened at once', async () => {
    const chat = new Chat().answered().fails({ ago: 30_000 }).says('idle');
    expect(await chat.first()).toBe('failed');
    const late = new Chat().answered().fails({ ago: 30_000 }).says('idle');
    const text = late.logs[ID];
    late.logs[ID] = () => Promise.reject(new Error('EBUSY'));
    expect(await late.first()).toBe('idle');
    late.logs[ID] = text;
    expect(await late.until(1000)).toEqual(['failed']);
  });

  it('is over when the chat is taken up again', async () => {
    const inNewProcess = new Chat().fails({ ago: 30_000 });
    inNewProcess.says('idle', { startedAt: inNewProcess.clock.wall() });
    expect(await inNewProcess.first()).toBe('idle');
    const inSameOne = new Chat().fails({ ago: 30_000 });
    inSameOne.says('idle', { sessionSince: inSameOne.clock.wall() });
    expect(await inSameOne.first()).toBe('idle');
  });
});

const WAITS = 'awaiting-input?';

describe('a dialog', () => {
  it('that stops a turn is a wait, however short the turn was', async () => {
    for (let offset = 0; offset < 1000; offset += 100) {
      const chat = new Chat().answered().says('idle');
      await chat.first();
      await chat.until(1000 + offset);
      chat.prompts();
      await chat.until(1300 + offset);
      chat.opensDialog();
      await chat.until(1400 + offset);
      chat.calls({ ago: 110 });
      // The next read, or the second look of the one before that has not ended yet.
      const before = Math.floor((1300 + offset) / SECOND);
      await chat.until((before + 1) * SECOND + 400);
      expect([offset, chat.tiles]).toEqual([offset, ['awaiting-input']]);
      expect(await chat.until(6000)).toContain(WAITS);
      expect(chat.tile).toEqual(['awaiting-input', 1300 + offset]);
      chat.says('busy');
      expect(await chat.until(7000)).toEqual(['working']);
    }
  });

  it('that stopped a turn before the hub started is one, also when the log fails at first', async () => {
    const stopped = () =>
      new Chat()
        .answered()
        .writes('user', undefined, { ago: 30_000 })
        .calls({ ago: 29_000 })
        .opensDialog();
    expect(await stopped().first()).toBe(WAITS);
    const late = stopped();
    const text = late.logs[ID];
    late.logs[ID] = () => Promise.reject(new Error('EBUSY'));
    late.says('waiting', {
      waitingFor: 'dialog open',
      statusUpdatedAt: late.clock.wall() - 28_000,
    });
    expect(await late.first()).toBe('idle?');
    late.logs[ID] = text;
    expect(await late.until(3000)).toEqual([WAITS, WAITS, WAITS]);
  });

  it('that stopped a turn before the hub started is one without its call too, when that turn was young', async () => {
    for (const [ago, tile] of [
      [1000, WAITS],
      [1001, 'idle?'],
    ] as const) {
      const chat = new Chat().answered().writes('user', undefined, { ago });
      // The hub starts half a minute later.
      chat.opensDialog();
      await chat.clock.pass(30_000);
      expect([ago, await chat.first()]).toEqual([ago, tile]);
    }
  });

  it('is taken for a wait when it is a menu right after Esc or a denied permission', async () => {
    for (const denied of [false, true]) {
      const chat = new Chat().answered().says('idle');
      await chat.first();
      await chat.until(1000);
      chat.prompts();
      await chat.until(4000);
      if (denied) chat.calls();
      await chat.until(8500);
      // What both leave in the log.
      chat.says('idle').writes('user');
      await chat.until(9200);
      chat.opensDialog();
      // The first read after it looks at the log twice.
      await chat.until(10_400);
      expect(await chat.until(13_000)).toEqual([WAITS, WAITS, WAITS]);
      chat.says('idle');
      await chat.until(14_000);
      expect(await chat.until(16_000)).toEqual(['idle', 'idle']);
    }
  });

  it('that stops a turn is a wait without its call in the log, which a terminal on Windows can hold back', async () => {
    for (let offset = 0; offset < 1000; offset += 100) {
      const chat = new Chat().answered().says('idle');
      await chat.first();
      await chat.until(1000 + offset);
      chat.prompts();
      await chat.until(1300 + offset);
      chat.opensDialog();
      await chat.until(3400);
      expect([offset, await chat.until(6000)]).toEqual([
        offset,
        [WAITS, WAITS, WAITS],
      ]);
    }
  });

  it('that stops a turn of Claude itself is a wait, when a command in the background has ended', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('shell');
    expect(await chat.until(5100)).toContain('done');
    // No read sees this turn run.
    chat.says('busy').writes('user');
    await chat.until(5700);
    chat.opensDialog();
    await chat.until(6400);
    expect(await chat.until(8000)).toEqual([WAITS, WAITS]);
  });

  it('is of a turn that began up to a second before it', async () => {
    for (const [ms, tile] of [
      [2000, WAITS],
      [2001, 'idle?'],
    ] as const) {
      const chat = new Chat().answered().says('idle');
      await chat.first();
      await chat.until(1000);
      chat.writes('user');
      await chat.until(ms);
      chat.opensDialog();
      await chat.until(3400);
      expect(await chat.until(5000)).toEqual([tile, tile]);
    }
  });

  it('that was typed in a turn of less than a second lights up for no moment', async () => {
    const chat = new Chat().answered().says('idle');
    await chat.first();
    await chat.until(1100);
    chat.prompts();
    await chat.until(1950);
    chat.opensDialog();
    await chat.until(2100);
    expect(chat.tiles).toEqual(['idle']);
    chat.answers({ ago: 190 });
    await chat.until(2400);
    expect(chat.tiles).toEqual(['done']);
    expect(await chat.until(4000)).toEqual(['done', 'done']);
  });

  it('that opened before the answer did not wait for its end', async () => {
    for (const [ago, tile] of [
      [99, WAITS],
      [100, 'done'],
    ] as const) {
      const chat = new Chat().prompts();
      await chat.first();
      await chat.until(1500);
      chat.opensDialog();
      await chat.until(1600);
      chat.answers({ ago });
      await chat.until(2400);
      expect(await chat.until(4000)).toEqual([tile, tile]);
    }
  });

  it('that opened before the answer is a wait also when no read saw that turn', async () => {
    const chat = new Chat().answered().says('idle');
    await chat.first();
    await chat.until(1100);
    chat.prompts();
    await chat.until(1300);
    chat.opensDialog();
    await chat.until(1700);
    chat.answers();
    await chat.until(2400);
    expect(await chat.until(4000)).toEqual([WAITS, WAITS]);
  });

  it('that stopped a turn before anybody was told of the session is one', async () => {
    const chat = new Chat().prompts();
    // The start times of the processes are not there yet.
    chat.isStartingNow = true;
    expect(await chat.first()).toBeUndefined();
    await chat.until(100);
    chat.calls();
    await chat.until(2500);
    chat.opensDialog();
    await chat.until(3900);
    chat.isStartingNow = false;
    expect(await chat.until(5000)).toEqual([WAITS, WAITS]);
  });

  it('is a menu in a session with a result, which stays as it was', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('idle');
    await chat.until(2500);
    chat.opensDialog();
    expect(new Set(await chat.until(30_000))).toEqual(new Set(['done']));
    expect(chat.tile).toEqual(['done', 500]);
    chat.says('idle');
    expect(await chat.until(32_000)).toEqual(['done', 'done']);
    // Opened and closed between two reads.
    chat.says('idle');
    expect(await chat.until(33_000)).toEqual(['done']);
    expect(chat.tile).toEqual(['done', 500]);
  });

  it('is a menu after a turn that failed, and after an old answer', async () => {
    const chat = new Chat().fails({ ago: 30_000 }).opensDialog();
    expect(await chat.first()).toBe('failed');
    const old = new Chat().answered().says('idle');
    expect(await old.first()).toBe('idle');
    old.opensDialog();
    // Not even for the 0.4 s of a second look.
    expect(await old.until(1000)).toEqual(['idle']);
    old.says('idle');
    expect(await old.until(2000)).toEqual(['idle']);
  });

  it('that was typed in a turn is a menu when the turn finishes, also before the log has that', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(950);
    chat.opensDialog();
    await chat.until(1100);
    chat.answers({ ago: 190 });
    expect(await chat.until(4000)).toEqual(['done', 'done', 'done']);
    expect(chat.tile).toEqual(['done', 910]);
  });

  it.each([
    ['in a new session', (chat: Chat) => chat.says('idle')],
    [
      'after Esc',
      (chat: Chat) => chat.says('idle').writes('user', undefined, { ago: 9 }),
    ],
    [
      'after /clear',
      (chat: Chat) =>
        chat.answered().says('idle', {
          sessionId: OTHER,
          sessionSince: chat.clock.wall(),
        }),
    ],
  ])('is a menu, probably, %s', async (_when, before) => {
    const chat = before(new Chat());
    expect(await chat.first()).toBe('idle');
    await chat.until(1500);
    chat.opensDialog();
    await chat.until(2400);
    expect(await chat.until(4000)).toEqual(['idle?', 'idle?']);
  });

  it.each([
    ['whose log says nothing', (chat: Chat) => chat],
    ['that Esc stopped', (chat: Chat) => chat.writes('user')],
    ['without a log', (chat: Chat) => ((chat.logs = {}), chat)],
  ])('right after a turn %s is a wait', async (_what, ends) => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(1500);
    ends(chat).opensDialog();
    await chat.until(2400);
    expect(chat.tiles).toEqual(['awaiting-input']);
    expect(await chat.until(5000)).toEqual([WAITS, WAITS, WAITS]);
  });

  it('that a helper waits for is a wait, although the turn has finished', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(1500);
    chat.answers();
    await chat.until(10_500);
    chat.opensDialog();
    await chat.until(11_400);
    expect(await chat.until(13_000)).toEqual([WAITS, WAITS]);
  });

  it.each(['idle', 'shell'])(
    'is a menu again once the helper has ended and it is %s',
    async (status) => {
      const chat = new Chat().prompts();
      await chat.first();
      await chat.until(1500);
      chat.answers();
      await chat.until(10_500);
      chat.says(status);
      expect(await chat.until(12_000)).toEqual(['done', 'done']);
      chat.opensDialog();
      expect(await chat.until(14_000)).toEqual(['done', 'done']);
    }
  );

  it('belongs to the end of a turn for a second, and not longer when something worked', async () => {
    for (const [ms, tile] of [
      [2900, 'done'],
      [2901, WAITS],
    ] as const) {
      const chat = new Chat().prompts();
      await chat.first();
      await chat.until(1900);
      chat.answers();
      // The read in between saw `busy`, 0.1 s after the answer.
      await chat.until(ms);
      chat.opensDialog();
      await chat.until(3400);
      expect(await chat.until(4000)).toEqual([tile]);
    }
  });

  it('that a helper waits for is a wait also when nobody knows since when', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(1500);
    chat.answers();
    await chat.until(2500);
    chat.says('waiting', {
      waitingFor: 'dialog open',
      statusUpdatedAt: undefined,
    });
    expect(await chat.until(4000)).toEqual([WAITS, WAITS]);
  });

  it('costs one more look and 0.4 s, and only once', async () => {
    const chat = new Chat().says('idle').writes('user', undefined, { ago: 9 });
    await chat.first();
    await chat.until(500);
    // Somebody has set the clock back, so it is young for an hour.
    chat.says('waiting', {
      waitingFor: 'dialog open',
      statusUpdatedAt: chat.clock.wall() + 3_600_000,
    });
    chat.logsLookedAt = 0;
    await chat.until(1399);
    expect(chat.logsLookedAt).toBe(1);
    await chat.until(1400);
    expect(chat.logsLookedAt).toBe(2);
    await chat.until(9500);
    expect(chat.logsLookedAt).toBe(2 + 8);
  });

  it('has no second look when it is a second old, or says since when it is no more', async () => {
    for (const [ago, looks] of [
      [1000, 1],
      [999, 2],
      [null, 1],
    ] as const) {
      const chat = new Chat().writes('user', undefined, { ago: 1 });
      chat.says('waiting', {
        waitingFor: 'dialog open',
        statusUpdatedAt: ago === null ? undefined : chat.clock.wall() - ago,
      });
      await chat.first();
      await chat.until(900);
      expect(chat.logsLookedAt).toBe(looks);
    }
  });
});

describe('a command in the background', () => {
  it('is no work once the turn is over, and is when it starts one', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.answers().says('shell');
    expect(new Set(await chat.until(30_500))).toEqual(new Set(['done']));
    expect(chat.tile).toEqual(['done', 500]);
    chat.says('busy').writes('user');
    expect(await chat.until(31_000)).toEqual(['working']);
    await chat.until(31_500);
    chat.answers().says('idle');
    expect(await chat.until(32_000)).toEqual(['done']);
    expect(chat.tile).toEqual(['done', 31_500]);
  });

  it('runs on after Esc and after an error', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    await chat.until(500);
    chat.writes('user').says('shell');
    expect(await chat.until(2000)).toEqual(['idle', 'idle']);
    chat.prompts();
    await chat.until(2500);
    chat.fails().says('shell');
    expect(await chat.until(4000)).toEqual(['failed', 'failed']);
  });

  it('is probably work as long as no log says anything', async () => {
    const chat = new Chat().says('shell');
    expect(await chat.first()).toBe('working?');
    chat.logs[ID] = '{"type":"mode"}\n';
    expect(await chat.until(2000)).toEqual(['working?', 'working?']);
    chat.answered();
    expect(await chat.until(3000)).toEqual(['idle']);
  });
});

describe('the log of a session', () => {
  it('leaves nothing but the end of a turn and its time', async () => {
    const MARK = 'zebra';
    const made = new MadeUp();
    const marked = {
      [MARK]: MARK,
      credential: MARK,
      requestId: MARK,
      toolUseResult: { [MARK]: [MARK] },
    };
    const log = (stop_reason: string, change = {}) =>
      [
        { type: MARK, timestamp: MARK, ...marked },
        {
          type: 'assistant',
          timestamp: new Date(made.clock.wall() + 1).toISOString(),
          ...marked,
          message: { ...marked, stop_reason, content: [{ text: MARK }] },
          ...change,
        },
        `{"half of one":"${MARK}`,
      ]
        .map((l) => `${typeof l === 'string' ? l : JSON.stringify(l)}\n`)
        .join('');
    made.logs = {
      'answer-1': log('end_turn'),
      'failed-1': log(MARK, { isApiErrorMessage: true, error: MARK }),
      'called-1': log('tool_use'),
      'others-1': log(MARK),
      'broken-1': () => Promise.reject(new Error(`EACCES '/${MARK}'`)),
    };
    const ids = Object.keys(made.logs);
    const since = { statusUpdatedAt: made.clock.wall() };
    ids.forEach((sessionId, i) => made.session(i + 1, { sessionId }));
    const w = made.watched();
    await w.after(0);
    ids.forEach((sessionId, i) =>
      made.session(i + 1, {
        sessionId,
        status: sessionId === 'called-1' ? 'waiting' : 'idle',
        waitingFor: 'dialog open',
        ...since,
      })
    );
    expect(await w.after(SECOND)).toEqual([
      'done',
      'failed',
      WAITS,
      'idle',
      'idle',
    ]);
    expect(made.logsNotRead).toEqual([[5, 'not-opened']]);
    const all = [w.sources.sessions(), w.sources.states(), w.faults];
    expect(JSON.stringify([...all, made.logsNotRead])).not.toContain(MARK);
  });

  it('is not looked at while a turn runs or waits', async () => {
    const chat = new Chat().answered().prompts();
    await chat.first();
    await chat.until(3000);
    for (const waitingFor of ['permission prompt', 'input needed', 'zebra']) {
      chat.says('waiting', { waitingFor });
      await chat.until(chat.now + 2000);
    }
    chat.says('resting');
    await chat.until(chat.now + 2000);
    chat.says(undefined);
    await chat.until(chat.now + 2000);
    expect(chat.logsLookedAt).toBe(0);
  });

  it('that cannot be read leaves the session as its file says, and is told once', async () => {
    const chat = new Chat().prompts();
    await chat.first();
    chat.logs[ID] = () => Promise.reject(new Error("EACCES '/zebra'"));
    chat.says('idle');
    expect(await chat.until(3000)).toEqual(['idle', 'idle', 'idle']);
    chat.prompts();
    chat.logs[ID] = () => Promise.reject(new Error("EACCES '/zebra'"));
    await chat.until(4000);
    chat.says('idle');
    expect(await chat.until(6000)).toEqual(['idle', 'idle']);
    expect(chat.logsNotRead).toEqual([[PID, 'not-opened']]);
  });

  it('is looked at once in each read while the session is idle, and read once', async () => {
    const made = new MadeUp();
    for (let pid = 1; pid <= 20; pid++) {
      const sessionId = `idle-session-${pid}`;
      made.session(pid, { status: 'idle', sessionId });
      made.logs[sessionId] = '{"type":"user"}\n';
    }
    const w = made.watched();
    await w.after(59 * SECOND);
    expect(made.listings).toBe(60);
    // So 72,000 in an hour.
    expect(made.logsLookedAt).toBe(1200);
    expect(made.logsRead).toHaveLength(20);
    expect(w.faults).toEqual([]);
  });
});
