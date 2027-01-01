import { isFileTime, type Started } from './processes';
import type { Clock } from './sources';

// One PowerShell answers "when did process N start" for as long as the hub runs: a start takes
// seconds, so nobody can have one for each question. This is what is said to it and how it lives.
// The program itself is in node/powershell.ts.

/** The first answer comes after the start of PowerShell. */
const FIRST_ANSWER_MS = 60_000;
/** How long a read waits, for its turn and its answers. What comes later is for nobody. */
const WAIT_MS = 2000;
/** How long it may owe an answer. Longer than a hub is ever busy. */
const SILENCE_MS = 10_000;
const BETWEEN_STARTS_MS = 60_000;
const MOST_FAILURES = 5;
/** One that has worked for so long ends the row of failures before it. */
const WORKED_MS = 600_000;

/** Of a line that has no end yet. */
const LONGEST_LINE = 64;
const ANSWER = /^(\d{1,10}) (\d{0,20})$/;

/** Why there is no helper any more. */
export type HelperFailure = 'not-started' | 'ended' | 'silent' | 'nonsense';

export type StartTimesNotice =
  /** It has answered for the hub itself. `pid` is its own. */
  | { readonly is: 'ready'; readonly pid: number | null }
  | { readonly is: HelperFailure }
  /** It is not started again by this hub. */
  | { readonly is: 'given-up' };

/** What the program does. Nothing of it is called after `end()`. */
export interface ChildEvents {
  text(chunk: string): void;
  gone(why: 'not-started' | 'ended'): void;
}

export interface Child {
  readonly pid: number | null;
  write(text: string): void;
  /** Ends it, and waits for nothing. */
  end(): void;
}

/** Starts the program. It may throw. */
export type StartChild = (on: ChildEvents) => Child;

interface Helper {
  child: Child | null;
  readyAt: number | null;
  /** The questions without an answer, in their order. */
  asked: number[];
  /** What came of a line that has no end yet. */
  text: string;
  stopWatching(): void;
  /** Who waits for these answers. null: nobody, or nobody any more. */
  reader: Reader | null;
  /** Who waits for his turn. One question is open at a time, so no answer is taken for another one. */
  line: Reader[];
}

interface Reader {
  readonly pids: readonly number[];
  readonly answers: Map<number, Started>;
  /** Gives him what there is. */
  letGo(): void;
}

const NOTHING: ReadonlyMap<number, Started> = new Map();

export class StartTimes {
  private helper: Helper | null = null;
  private startedAt: number | null = null;
  private failures = 0;
  private isOver = false;

  constructor(
    private readonly given: {
      readonly ownPid: number;
      readonly clock: Clock;
      readonly start: StartChild;
      onNotice(notice: StartTimesNotice): void;
    }
  ) {}

  isStarting(): boolean {
    if (this.isOver) return false;
    return this.helper ? this.helper.readyAt === null : this.startedAt === null;
  }

  /** What the helper says about these. Whoever is not in the answer is not known. */
  async started(
    pids: readonly number[]
  ): Promise<ReadonlyMap<number, Started>> {
    if (pids.length === 0 || this.isOver) return NOTHING;
    const { helper } = this;
    if (helper === null) this.startIfDue();
    if (!helper) return NOTHING;
    // It owes an answer that nobody waits for. Either it starts, and the first sessions would be late with
    // every read, or it has kept somebody waiting for too long, and would keep this one too.
    if (helper.asked.length > 0 && helper.reader === null) return NOTHING;
    return new Promise((resolve) => {
      const answers = new Map<number, Started>();
      const reader: Reader = {
        pids,
        answers,
        letGo: () => {
          stopWaiting();
          if (helper.reader === reader) helper.reader = null;
          // So nobody asks for him later, and a slow helper gets no longer line.
          helper.line = helper.line.filter((other) => other !== reader);
          resolve(answers);
        },
      };
      const stopWaiting = this.patiently(WAIT_MS, reader.letGo);
      helper.line.push(reader);
      this.askForNext(helper);
    });
  }

  private askForNext(helper: Helper): void {
    if (helper.asked.length > 0) return;
    const reader = helper.line.shift();
    if (!reader) return;
    helper.reader = reader;
    this.ask(helper, reader.pids, SILENCE_MS);
  }

  /** For good. */
  stop(): void {
    this.isOver = true;
    this.drop();
  }

  private startIfDue(): void {
    const now = this.given.clock.elapsed();
    if (this.startedAt !== null && now - this.startedAt < BETWEEN_STARTS_MS)
      return;
    this.startedAt = now;
    const helper: Helper = {
      child: null,
      readyAt: null,
      asked: [],
      text: '',
      stopWatching: () => {},
      reader: null,
      line: [],
    };
    this.helper = helper;
    // Only what comes from the one that is there now counts.
    const ifThere = (act: () => void) => {
      if (this.helper === helper) act();
    };
    try {
      helper.child = this.given.start({
        text: (chunk) => ifThere(() => this.hear(helper, chunk)),
        gone: (why) => ifThere(() => this.fail(why)),
      });
    } catch {
      // The message can hold a path. That it did not start is all there is to say.
      return ifThere(() => this.fail('not-started'));
    }
    if (this.helper !== helper) return helper.child.end();
    // A helper that can answer, and not with a start time, shows it here.
    this.ask(helper, [this.given.ownPid], FIRST_ANSWER_MS);
  }

  private ask(helper: Helper, pids: readonly number[], limitMs: number): void {
    helper.asked = [...pids];
    this.watch(helper, limitMs);
    helper.child?.write(pids.map((pid) => `${pid}\n`).join(''));
  }

  private watch(helper: Helper, limitMs: number): void {
    helper.stopWatching();
    helper.stopWatching = this.patiently(limitMs, () => this.fail('silent'));
  }

  private hear(helper: Helper, chunk: string): void {
    const lines = (helper.text + chunk).split('\n');
    helper.text = lines.pop() ?? '';
    const isWrong =
      lines.some((line) => !this.take(helper, line)) ||
      helper.text.length > LONGEST_LINE;
    if (isWrong) return this.fail('nonsense');
    // Only now: a line too many in this chunk would be taken for an answer to the next question.
    this.askForNext(helper);
  }

  /** false: this is no answer to what was asked. */
  private take(helper: Helper, line: string): boolean {
    const [, pid, start] = ANSWER.exec(line.replace(/\r$/, '')) ?? [];
    if (pid === undefined || Number(pid) !== helper.asked.shift()) return false;
    if (helper.readyAt === null) {
      if (!isFileTime(start)) return false;
      helper.readyAt = this.given.clock.elapsed();
      this.given.onNotice({ is: 'ready', pid: helper.child?.pid ?? null });
    }
    helper.reader?.answers.set(Number(pid), start === '' ? null : start);
    if (helper.asked.length > 0) this.watch(helper, SILENCE_MS);
    else {
      helper.stopWatching();
      helper.reader?.letGo();
    }
    return true;
  }

  private fail(why: HelperFailure): void {
    const readyAt = this.helper?.readyAt ?? null;
    const hasWorked =
      readyAt !== null && this.given.clock.elapsed() - readyAt >= WORKED_MS;
    this.failures = hasWorked ? 1 : this.failures + 1;
    this.drop();
    this.given.onNotice({ is: why });
    if (this.failures < MOST_FAILURES) return;
    this.isOver = true;
    this.given.onNotice({ is: 'given-up' });
  }

  private drop(): void {
    const { helper } = this;
    this.helper = null;
    helper?.stopWatching();
    for (const reader of [helper?.reader, ...(helper?.line ?? [])])
      reader?.letGo();
    helper?.child?.end();
  }

  /**
   * In two steps. After a thread was busy or a machine has slept, a timer runs before anybody has
   * looked at what came meanwhile. The second step gives that its turn.
   */
  private patiently(ms: number, act: () => void): () => void {
    const { clock } = this.given;
    let cancel = clock.after(ms / 2, () => {
      cancel = clock.after(ms / 2, act);
    });
    return () => cancel();
  }
}
