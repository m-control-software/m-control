import type { AgentSession } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { checked } from './check';
import type { EntryFault, Found, HeldSession, ObservedSession } from './facts';
import type { Moment } from './history';
import type { PerProcess } from './identity';
import { Sessions } from './sessions';

/** What Node takes for a timer. A larger number would run at once, again and again. */
const LONGEST_MS = 2 ** 31 - 1;

/**
 * One place that m-control reads for one agent and one profile. What a reader has to keep to is
 * in packages/agents/AGENTS.md: one file open at a time, and a child process for what can block.
 */
export interface Source {
  /** For the log and for people. */
  readonly name: string;
  readonly agent: AgentSession['agent'];
  readonly profile: string;
  readonly kind: AgentSession['statusSource'];
  readonly perProcess: PerProcess;
  /** How often it is read. */
  readonly everyMs: number;
  /** After which time a read counts as failed. */
  readonly limitMs: number;
  /** For how long a reading is told as what is now. More than the other two together. */
  readonly freshMs: number;
  /**
   * Gives every session that it sees, and what it knows about the process of each held one that
   * it does not see. It throws when it cannot read its list, and stops when the signal says so.
   */
  read(signal: AbortSignal, held: readonly HeldSession[]): Promise<Found>;
}

/** Both clocks and the timers. The hub hands in the real ones. */
export interface Clock {
  /** The clock of the day, in ms since 1970. */
  wall(): number;
  /** A clock that only runs forward, in ms. */
  elapsed(): number;
  /** Calls once, later. Gives a function that takes it back. */
  after(ms: number, act: () => void): () => void;
}

/** `late`: no answer within its limit. `invalid`: its answer is not `Found`. */
export type FailedBecause = 'threw' | 'late' | 'invalid';

/** How a source is. It has nothing of an error but this one word. */
export interface SourceState {
  readonly name: string;
  readonly agent: AgentSession['agent'];
  readonly profile: string;
  readonly kind: AgentSession['statusSource'];
  /** `absent`: nothing is set up for it here. null: its first read has not ended yet. */
  readonly state: 'ok' | 'absent' | 'failed' | null;
  /** When the first read began that found it so. */
  readonly since: string | null;
  readonly reason: FailedBecause | null;
}

/** For the log of the hub. */
export interface Fault extends Omit<EntryFault, 'reason'> {
  readonly source: string;
  readonly reason: FailedBecause | EntryFault['reason'];
  /** What was thrown. It can hold a path, so it is for no client. */
  readonly error: unknown;
}

type OnFault = (fault: Fault) => void;

/** One source with its sessions, its timer and its state. It knows of no other one. */
class Runner {
  readonly sessions: Sessions;
  private state: Pick<SourceState, 'state' | 'since' | 'reason'> = {
    state: null,
    since: null,
    reason: null,
  };
  private cancelNext = () => {};
  /** The read that has not ended yet, also when nobody waits for it any more. */
  private open: { giveUp(): void } | null = null;
  private entryFaults = new Set<string>();

  constructor(
    hubId: string,
    private readonly source: Source,
    private readonly clock: Clock,
    private readonly onFault: OnFault
  ) {
    const { agent, profile, kind, perProcess, freshMs } = source;
    this.sessions = new Sessions({
      hubId,
      agent,
      profile,
      kind,
      perProcess,
      freshMs,
    });
  }

  get told(): SourceState {
    const { name, agent, profile, kind } = this.source;
    return { name, agent, profile, kind, ...this.state };
  }

  readonly next = (): void => {
    // First, so that nothing that goes wrong below can end the round.
    this.cancelNext = this.clock.after(this.source.everyMs, this.next);
    // Never a second one on top: a source that hangs would pile them up.
    if (this.open === null) void this.read();
  };

  stop(): void {
    this.cancelNext();
    this.open?.giveUp();
  }

  private async read(): Promise<void> {
    const { source, clock } = this;
    const at = this.now();
    const abort = new AbortController();
    let isGivenUp = false;
    const giveUp = () => {
      isGivenUp = true;
      cancelLimit();
      abort.abort();
    };
    const beLate = () => {
      giveUp();
      this.fail('late', at, null);
    };
    const cancelLimit = clock.after(source.limitMs, beLate);
    this.open = { giveUp };

    let given: unknown;
    let thrown: { error: unknown } | null = null;
    try {
      given = await source.read(abort.signal, this.sessions.held());
    } catch (error) {
      thrown = { error };
    }
    this.open = null;
    // Whatever comes after the limit is dropped, also a good answer.
    if (isGivenUp) return;
    // A thread that was busy has not run the timer yet.
    if (clock.elapsed() - at.elapsed > source.limitMs) return beLate();
    cancelLimit();
    if (thrown) this.fail('threw', at, thrown.error);
    else this.take(given, at);
  }

  private take(given: unknown, at: Moment): void {
    let answer: ReturnType<typeof checked>;
    try {
      answer = checked(given);
    } catch (error) {
      this.fail('invalid', at, error);
      return;
    }
    const { found, faults } = answer;
    faults.push(...this.sessions.take(found, at));
    this.become(found.absent ? 'absent' : 'ok', null, at);

    // Told when it is new, and not again with every read.
    const before = this.entryFaults;
    this.entryFaults = new Set(faults.map((fault) => JSON.stringify(fault)));
    for (const fault of faults)
      if (!before.has(JSON.stringify(fault)))
        this.onFault({ source: this.source.name, ...fault, error: null });
  }

  private fail(reason: FailedBecause, at: Moment, error: unknown): void {
    if (this.become('failed', reason, at))
      this.onFault({
        source: this.source.name,
        reason,
        pid: null,
        field: null,
        error,
      });
  }

  /** Whether anything changed. */
  private become(
    state: SourceState['state'],
    reason: FailedBecause | null,
    at: Moment
  ): boolean {
    const before = this.state;
    if (before.state === state && before.reason === reason) return false;
    const since =
      before.state === state ? before.since : new Date(at.wall).toISOString();
    this.state = { state, since, reason };
    return true;
  }

  private now(): Moment {
    return { wall: this.clock.wall(), elapsed: this.clock.elapsed() };
  }
}

/**
 * Reads every source by itself, each with its own timer, limit and state. One that throws, hangs
 * or gives nonsense changes only its own state and leaves its sessions as they were, to get old.
 *
 * A session gets old without any event, so ask for sessions() again from time to time.
 */
export class Sources {
  private readonly runners: Runner[];
  private readonly clock: Clock;
  private isStarted = false;

  constructor(given: {
    readonly hubId: string;
    readonly sources: readonly Source[];
    readonly clock: Clock;
    /** For the log. It must not throw. */
    readonly onFault: OnFault;
  }) {
    given.sources.forEach(refuseWithoutNumbers);
    refuseTwoOfOne(given.sources);
    this.clock = given.clock;
    this.runners = given.sources.map(
      (source) => new Runner(given.hubId, source, given.clock, given.onFault)
    );
  }

  start(): void {
    if (this.isStarted) return;
    this.isStarted = true;
    for (const runner of this.runners) runner.next();
  }

  /** For good. What was read stays, and gets old. */
  stop(): void {
    this.isStarted = true;
    for (const runner of this.runners) runner.stop();
  }

  /** Every session of every source, as it is now. */
  sessions(): ObservedSession[] {
    const now = { wall: this.clock.wall(), elapsed: this.clock.elapsed() };
    return this.runners.flatMap((runner) => runner.sessions.all(now));
  }

  states(): SourceState[] {
    return this.runners.map((runner) => runner.told);
  }

  /**
   * Stops showing a session that has ended. It does not come back while its source still lists
   * it. false: there is none with this id that has ended.
   */
  dismiss(id: string): boolean {
    return this.runners.some((runner) => runner.sessions.dismiss(id));
  }
}

function refuseWithoutNumbers(source: Source): void {
  for (const name of ['everyMs', 'limitMs', 'freshMs'] as const) {
    const value: unknown = source[name];
    if (typeof value === 'number' && value > 0 && value <= LONGEST_MS) continue;
    throw new MControlError(
      `The source "${source.name}" has no usable ${name}. There is no default: give it a number of ` +
        `milliseconds from 1 to ${LONGEST_MS}.`,
      'AGENT_SOURCE_INVALID'
    );
  }
}

function refuseTwoOfOne(sources: readonly Source[]): void {
  sources.forEach((source, i) => {
    const first = sources
      .slice(0, i)
      .find((s) => s.agent === source.agent && s.profile === source.profile);
    if (!first) return;
    throw new MControlError(
      `The sources "${first.name}" and "${source.name}" are both for the agent ${source.agent} and the ` +
        `profile "${source.profile}". There can be one: let it read both places, or leave one out.`,
      'AGENT_SOURCE_INVALID'
    );
  });
}
