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
    startedAt: this.began - 60 * SECOND,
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

describe('the log of a session', () => {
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

  it('is looked at 72,000 times in an hour of 20 idle sessions, and read 20 times', async () => {
    const made = new MadeUp();
    for (let pid = 1; pid <= 20; pid++) {
      const sessionId = `idle-session-${pid}`;
      made.session(pid, { status: 'idle', sessionId });
      made.logs[sessionId] = '{"type":"user"}\n';
    }
    const w = made.watched();
    await w.after(3599 * SECOND);
    expect(made.listings).toBe(3600);
    expect(made.logsLookedAt).toBe(72_000);
    expect(made.logsRead).toHaveLength(20);
    expect(w.faults).toEqual([]);
  }, 60_000);
});
