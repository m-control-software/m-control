import {
  type Clock,
  type HookSays,
  type Moment,
  type Sources,
  saysOf,
} from '@m-control/agents';
import type { HookEvent, HookEventTaken } from '@m-control/contracts';

/** How long an event waits for its session: a file can be read a moment later. */
const WAIT_MS = 5000;
/** So many of them wait at most. Whatever comes on top is dropped. */
export const MOST_WAITING = 100;
/** Many events in a row are one change of the board. */
const TOGETHER_MS = 20;
/** How often the log may say that some were not used. */
const LOG_MS = 60_000;

/**
 * Why events were not used, as numbers. `unknown`: no list of its agent has it. `noSession`: nobody has the
 * session that it names. `tooMany`: there was no place to wait.
 */
export type NotUsed = Record<'unknown' | 'noSession' | 'tooMany', number>;
const NONE: NotUsed = { unknown: 0, noSession: 0, tooMany: 0 };

interface Waiting {
  readonly agent: Exclude<HookEvent['harness'], 'test'>;
  readonly agentId: string;
  readonly says: HookSays;
  readonly at: Moment;
}

export interface HookEventsOptions {
  readonly sources: Pick<Sources, 'hear'>;
  readonly clock: Clock;
  /** A session is not any more as it was told. */
  onChanged(): void;
  /** For the log, once a minute at most. Nothing else of an event gets there. */
  onNotUsed(counts: NotUsed): void;
}

/**
 * What hooks say, on its way to the sessions. Whoever may send an event can be any program of the user, so
 * nothing of one is believed but its shape: what it may do is in packages/agents. All of it is in memory only.
 */
export class HookEvents {
  /** Trials of `mctl hub hooks try`, which asks for this number: the program itself says nothing. */
  trials = 0;
  private waiting: Waiting[] = [];
  private notUsed = NONE;
  private cancelDrop: (() => void) | null = null;
  private cancelChange: (() => void) | null = null;
  private cancelLog: (() => void) | null = null;

  constructor(private readonly given: HookEventsOptions) {}

  /** The answer is the same whatever came of it: nobody finds out here which sessions there are. */
  take({ harness, event, sessionId, kind }: HookEvent): HookEventTaken {
    const taken = { taken: true } as const;
    if (harness === 'test') {
      this.trials += 1;
      return taken;
    }
    const says = saysOf(harness, event, kind);
    if (says === null) this.count('unknown');
    else if (sessionId === null) this.count('noSession');
    else
      this.hear({ agent: harness, agentId: sessionId, says, at: this.now() });
    return taken;
  }

  /** After a read: a session can be there now that some of them waited for. */
  lookAgain(): void {
    const { elapsed } = this.now();
    this.waiting = this.waiting.filter((one) => {
      if (this.tell(one)) return false;
      if (elapsed - one.at.elapsed < WAIT_MS) return true;
      this.count('noSession');
      return false;
    });
  }

  stop(): void {
    this.waiting = [];
    for (const cancel of [this.cancelDrop, this.cancelChange, this.cancelLog])
      cancel?.();
  }

  private hear(one: Waiting): void {
    if (this.tell(one)) return;
    if (this.waiting.length >= MOST_WAITING) return this.count('tooMany');
    this.waiting.push(one);
    this.dropLater();
  }

  private tell({ agent, agentId, says, at }: Waiting): boolean {
    if (!this.given.sources.hear(agent, agentId, says, at)) return false;
    this.cancelChange ??= this.given.clock.after(TOGETHER_MS, () => {
      this.cancelChange = null;
      this.given.onChanged();
    });
    return true;
  }

  /** Also when no read ends that could look for them. */
  private dropLater(): void {
    this.cancelDrop ??= this.given.clock.after(WAIT_MS, () => {
      this.cancelDrop = null;
      this.lookAgain();
      if (this.waiting.length > 0) this.dropLater();
    });
  }

  private count(why: keyof NotUsed): void {
    this.notUsed = { ...this.notUsed, [why]: this.notUsed[why] + 1 };
    this.cancelLog ??= this.given.clock.after(LOG_MS, () => {
      const counts = this.notUsed;
      this.cancelLog = null;
      this.notUsed = NONE;
      this.given.onNotUsed(counts);
    });
  }

  private now(): Moment {
    const { clock } = this.given;
    return { wall: clock.wall(), elapsed: clock.elapsed() };
  }
}
