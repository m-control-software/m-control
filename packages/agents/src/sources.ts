import type { AgentSession } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { checked } from './check';
import type { Clock } from './clock';
import {
  type ConversationAnswer,
  type ConversationAsked,
  type ConversationNotRead,
  type ConversationPart,
  type ConversationPlace,
  withoutEntries,
} from './conversation';
import type { EntryFault, Found, HeldSession, ObservedSession } from './facts';
import type { Moment } from './history';
import type { HookSays } from './hook-facts';
import type { PerProcess } from './identity';
import { OneAtATime } from './one-at-a-time';
import { Sessions } from './sessions';
import type { SessionProcess } from './window';

export type { Clock } from './clock';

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
  /** What names the profile in the id of a session: the key of a Profile, and never its label. */
  readonly profile: string;
  /** The word of the user for the profile. Only passed on, and never in a log or an error. */
  readonly label: string | null;
  readonly kind: AgentSession['statusSource'];
  readonly perProcess: PerProcess;
  /** How often it is read. */
  readonly everyMs: number;
  /** After which time a read counts as failed. */
  readonly limitMs: number;
  /**
   * For how long a reading is told as what is now. It has to be more than the other two together:
   * the next reading can be that late, and the sessions would be old in between.
   */
  readonly freshMs: number;
  /**
   * Gives every session that it sees, and what it knows about the process of each held one that
   * it does not see. It throws when it cannot read its list, and stops when the signal says so.
   */
  read(signal: AbortSignal, held: readonly HeldSession[]): Promise<Found>;
  /**
   * A part of the conversation of a session that it gave. Without it, nobody can read one. It stops when
   * the signal says so. It says with a word why it could not, and never with an error.
   */
  conversation?(
    asked: ConversationAsked,
    signal: AbortSignal
  ): Promise<ConversationAnswer>;
  /**
   * The folder that a session runs in, for a request to open it. null: it does not know. It reads it anew,
   * keeps it nowhere, and never throws.
   */
  folder?(process: SessionProcess, signal: AbortSignal): Promise<string | null>;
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

/** For the log of the hub too: a conversation that could not be read. */
export interface ConversationFault {
  readonly source: string;
  readonly is: ConversationNotRead;
  readonly pid: number | null;
  /** What was thrown, only with `threw`. It can hold a text or a path, so it is for no client. */
  readonly error: unknown;
}

/** A request for a conversation has its answer after that, whatever it is. */
const CONVERSATION_MS = 2000;
/** So many requests wait for the one that is read. */
const MOST_WAITING = 4;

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
  /** What is wrong with single sessions, and was told. */
  private toldFaults = new Set<string>();

  constructor(
    hubId: string,
    readonly source: Source,
    private readonly clock: Clock,
    private readonly onFault: OnFault,
    private readonly onRead: () => void
  ) {
    const { agent, profile, label, kind, perProcess, freshMs } = source;
    this.sessions = new Sessions({
      hubId,
      agent,
      profile,
      label,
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
    const before = this.state;
    const beLate = () => {
      giveUp();
      this.fail('late', at, null);
      this.tellRead(before, at);
    };
    const cancelLimit = clock.after(source.limitMs, beLate);
    this.open = { giveUp };

    const held = this.sessions.held();
    let given: unknown;
    let thrown: { error: unknown } | null = null;
    try {
      given = await source.read(abort.signal, held);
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
    else
      // Whatever goes wrong with an answer stays here. Outside, it would end the hub.
      try {
        this.take(given, held.length, at);
      } catch (error) {
        this.fail('invalid', at, error);
      }
    this.tellRead(before, at);
  }

  /** What it throws is a failure of this source, and one that goes on is told once. */
  private tellRead(before: Runner['state'], at: Moment): void {
    try {
      this.onRead();
    } catch (error) {
      this.state = before;
      this.fail('threw', at, error);
    }
  }

  private take(given: unknown, asked: number, at: Moment): void {
    const { found, faults } = checked(given, asked);
    const all = [...faults, ...this.sessions.take(found, at)];

    // Told when it is new, and not again with every read.
    const told = new Set<string>();
    let isAllTold = true;
    for (const fault of all) {
      const key = JSON.stringify(fault);
      const wasTold = this.toldFaults.has(key) || told.has(key);
      if (wasTold || this.tell({ ...fault, error: null })) told.add(key);
      else isAllTold = false;
    }
    this.toldFaults = told;
    // A fault that nobody could be told of has to show somewhere.
    if (isAllTold) this.become(found.absent ? 'absent' : 'ok', null, at);
    else this.become('failed', 'threw', at);
  }

  private fail(reason: FailedBecause, at: Moment, error: unknown): void {
    // When this cannot be told, the state says it all the same.
    if (this.become('failed', reason, at))
      this.tell({ reason, pid: null, field: null, error });
  }

  /** false: the function of the hub threw. That is no reason to end the hub, or this source. */
  private tell(fault: Omit<Fault, 'source'>): boolean {
    try {
      this.onFault({ source: this.source.name, ...fault });
      return true;
    } catch {
      return false;
    }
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
  private readonly hubId: string;
  /** One for all sources: Node has four threads for files, and the whole hub shares them. */
  private readonly conversations: OneAtATime;
  private readonly onConversationNotRead: (fault: ConversationFault) => void;
  /** By session, the words that the hub has heard. */
  private readonly toldOf = new Map<string, Set<ConversationNotRead>>();

  constructor(given: {
    readonly hubId: string;
    readonly sources: readonly Source[];
    readonly clock: Clock;
    /** For the log. When it throws, the source of the fault counts as failed. */
    readonly onFault: OnFault;
    /** After every read that has ended, taken or not. When it throws, that source counts as failed. */
    readonly onRead?: () => void;
    /** For the log: once for each session and word. */
    readonly onConversationNotRead?: (fault: ConversationFault) => void;
  }) {
    given.sources.forEach(refuseWithoutNumbers);
    given.sources.forEach(refuseTooShort);
    refuseTwoOfOne(given.sources);
    this.clock = given.clock;
    this.hubId = given.hubId;
    this.onConversationNotRead = given.onConversationNotRead ?? (() => {});
    this.conversations = new OneAtATime(
      given.clock,
      CONVERSATION_MS,
      MOST_WAITING
    );
    this.runners = given.sources.map(
      (source) =>
        new Runner(
          given.hubId,
          source,
          given.clock,
          given.onFault,
          given.onRead ?? (() => {})
        )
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
    this.conversations.stop();
  }

  /** Every session of every source, as it is now. */
  sessions(): ObservedSession[] {
    const now = { wall: this.clock.wall(), elapsed: this.clock.elapsed() };
    return this.runners.flatMap((runner) => runner.sessions.all(now));
  }

  /**
   * Takes what a hook says of the session of this agent with that id, in whatever profile. `at` is when it arrived.
   * What it changes is in sessions() at once. false: nobody has that session now.
   */
  hear(
    agent: AgentSession['agent'],
    agentId: string,
    says: HookSays,
    at: Moment
  ): boolean {
    return this.runners
      .filter(({ source }) => source.agent === agent)
      .map(({ sessions }) => sessions.hear(agentId, says, at))
      .includes(true);
  }

  /**
   * A part of the conversation of a session. It never throws, changes nothing of a session, and keeps
   * nothing of what it gives.
   */
  async conversationOf(
    id: string,
    place: ConversationPlace
  ): Promise<ConversationPart> {
    const runner = this.runners.find(({ sessions }) => sessions.whose(id));
    const conversation = runner?.source.conversation?.bind(runner.source);
    if (!runner || !conversation) return withoutEntries('no-conversation');
    const { hubId } = this;
    try {
      const answer = await this.conversations.run(async (signal) => {
        // Only now: a new chat can have begun while it waited.
        const session = runner.sessions.whose(id);
        if (!session) return null;
        const { agentId, since } = session;
        return conversation({ hubId, id, agentId, since, ...place }, signal);
      });
      if (answer === null) return withoutEntries('no-conversation');
      if (typeof answer === 'string') {
        this.tellOf(runner, id, answer, null);
        return withoutEntries('not-now');
      }
      if (answer.because) this.tellOf(runner, id, answer.because, null);
      return answer.part;
    } catch (error) {
      this.tellOf(runner, id, 'threw', error);
      return withoutEntries('not-now');
    }
  }

  /**
   * The process of a session that runs. null: it has ended, there is no such session, or its source gave no start
   * time, and a PID alone names no process. Whoever uses it compares that time with the system.
   */
  processOf(id: string): SessionProcess | null {
    if (this.sessions().find((one) => one.id === id)?.status === 'ended')
      return null;
    for (const { sessions } of this.runners) {
      const its = sessions.whose(id);
      if (its && its.pid !== null && its.startTime !== null)
        return { pid: its.pid, startTime: its.startTime };
    }
    return null;
  }

  /**
   * The folder of a session, read anew and kept nowhere. null: nobody knows it, or a file that hangs is in the way.
   * It never throws, and its answer comes within the limit of a conversation, whose place it takes.
   */
  async folderOf(id: string): Promise<string | null> {
    const runner = this.runners.find(({ sessions }) => sessions.whose(id));
    const process = this.processOf(id);
    const folder = runner?.source.folder?.bind(runner.source);
    if (!process || !folder) return null;
    try {
      const answer = await this.conversations.run(async (signal) => ({
        folder: await folder(process, signal),
      }));
      return typeof answer === 'string' ? null : answer.folder;
    } catch {
      // A source that is broken. What was thrown can have the path, so nobody hears of it.
      return null;
    }
  }

  private tellOf(
    { source, sessions }: Runner,
    id: string,
    is: ConversationNotRead,
    error: unknown
  ): void {
    const told = this.toldOf.get(id) ?? new Set();
    if (told.has(is)) return;
    for (const other of this.toldOf.keys())
      if (!this.runners.some((runner) => runner.sessions.whose(other)))
        this.toldOf.delete(other);
    this.toldOf.set(id, told.add(is));
    const pid = sessions.whose(id)?.pid ?? null;
    try {
      this.onConversationNotRead({ source: source.name, is, pid, error });
    } catch {
      // Whoever asked gets an answer all the same. That the log does not work shows elsewhere.
    }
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

function refuseTooShort({ name, everyMs, limitMs, freshMs }: Source): void {
  const least = everyMs + limitMs;
  if (freshMs > least) return;
  throw new MControlError(
    `The source "${name}" calls a reading fresh for ${freshMs} ms (freshMs), but the next one can take ` +
      `${least} ms (everyMs and limitMs). Its sessions would get old in between: make freshMs larger ` +
      `than ${least}.`,
    'AGENT_SOURCE_INVALID'
  );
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
