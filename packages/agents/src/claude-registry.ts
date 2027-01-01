import { MControlError } from '@m-control/core';
import {
  isAtRest,
  isDialog,
  parseFile,
  readingOf,
  type SessionFile,
  type TurnEnd,
} from './claude-file';
import { counts, type LastMessage } from './claude-log';
import { ClaudeLogs, type LogFiles, type LogNotRead } from './claude-logs';
import type { Found, HeldSession, Missing, NotRead, Reading } from './facts';
import { type Processes, processIs, type Started } from './processes';
import type { Clock, Source } from './sources';

/** Only these are session files. The `.key` files next to them hold credentials. */
const SESSION_FILE = /^([1-9]\d{0,9})\.json$/;
const nameOf = (pid: number) => `${pid}.json`;

const LARGEST_BYTES = 64 * 1024;
/** Claude Code can be writing the file right now. */
const AGAIN_AFTER_MS = 50;
/** So much later than its session file a log can be, with room to spare. */
const LOOK_AGAIN_AFTER_MS = 400;
const YOUNG_MS = 1000;
/** Who works for longer after the end of a turn is a helper. */
const AFTERWARDS_MS = 1000;
/** With one request each, the half of what one answer may have. */
const MOST_FILES = 500;
/** How long the files of the first look wait for the start times. */
const WAIT_FOR_STARTED_MS = 10_000;

/** The folder with the session files. Nothing here writes to it. */
export interface SessionFiles {
  /** null: there is no such folder. It throws when there is one that cannot be read. */
  names(): Promise<readonly string[] | null>;
  /** null: it is not there any more, or it is a link, a pipe or anything else that is no file. */
  look(name: string): Promise<{ readonly bytes: number } | null>;
  /** null: it is not there any more. */
  read(name: string, signal: AbortSignal): Promise<string | null>;
}

export interface RegistryOf {
  readonly files: SessionFiles;
  readonly logs: LogFiles;
  /** The end of the log of this process is not known. Told once for each session and word. */
  onLogNotRead(pid: number, because: LogNotRead): void;
  readonly processes: Processes;
  readonly clock: Clock;
  readonly platform: NodeJS.Platform;
  /** Every name of the home folder of the user. */
  readonly homes: readonly string[];
}

/** One file of a process that is there. `file` is null when it could not be read. */
interface Opened {
  readonly pid: number;
  readonly file: SessionFile | null;
  readonly end: TurnEnd | null;
}

/** What is kept of a process between two reads, to tell a new end of a turn from an old one. */
interface Watched {
  readonly startTime: string | null;
  /** When it was first read, unless a turn was running then. Its last answer was there before. */
  readonly foundAtRest: number | null;
  /** Since when the last turn that was read had been running. */
  busySince: string | null;
  /** When that was read. null: nobody has worked at a later read. */
  workedAt: number | null;
  /** The dialog whose log was looked at twice. */
  lookedTwice: string | null;
}

/** The sessions of Claude Code, from the files that it keeps for those that run. */
export function claudeRegistry(of: RegistryOf): Source {
  const registry = new Registry(of);
  return {
    name: 'claude',
    agent: 'claude',
    profile: 'default',
    kind: 'registry',
    perProcess: 'one',
    everyMs: 1000,
    limitMs: 5000,
    freshMs: 10_000,
    read: (signal, held) => registry.read(signal, held),
  };
}

class Registry {
  /** The files of the first look that nobody was told of yet. null: there was no look. */
  private waiting: { pids: Set<number>; readonly until: number } | null = null;

  private readonly logs: ClaudeLogs;
  private readonly watched = new Map<number, Watched>();

  constructor(private readonly of: RegistryOf) {
    const { logs: files, clock, onLogNotRead: onNotRead } = of;
    this.logs = new ClaudeLogs({ files, clock, onNotRead });
  }

  async read(
    signal: AbortSignal,
    held: readonly HeldSession[]
  ): Promise<Found> {
    const { processes } = this.of;
    const listed = await this.list();
    // Before anybody is asked: who starts now cannot answer in this read.
    const waiting = this.whoWaits(listed ?? []);
    const opened: Opened[] = [];
    this.logs.begin(listed ?? []);
    // One after the other: see "Rules for a reader" in AGENTS.md. Files of dead processes stay
    // closed, because some hundreds of them can be there.
    for (const pid of listed?.filter(processes.isThere) ?? []) {
      signal.throwIfAborted();
      if (opened.length === MOST_FILES) break;
      const file = await this.open(pid, signal);
      if (file === 'no file') continue;
      // Right after its file, so that the two are of one moment.
      const end = file && (await this.endOf(pid, file, signal));
      opened.push({ pid, file, end });
    }
    for (const pid of this.watched.keys())
      if (!listed?.includes(pid)) this.watched.delete(pid);
    signal.throwIfAborted();

    const pids = [...opened, ...held].flatMap(({ pid }) => pid ?? []);
    const started = await processes.started(
      [...new Set(pids)].filter(processes.isThere)
    );
    const missing = this.missing(held, opened, started);
    if (listed === null) return { absent: true, missing };

    const sessions: Reading[] = [];
    const notRead: NotRead[] = [];
    for (const { pid, file, end } of opened) {
      if (waiting.has(pid)) continue;
      const process = this.whatIs(pid, file?.startTime ?? null, started);
      if (file) sessions.push(readingOf(pid, process, file, end));
      else notRead.push({ pid, startTime: null, agentId: null, process });
    }
    return { absent: false, sessions, notRead, missing };
  }

  private async list(): Promise<number[] | null> {
    let names: readonly string[] | null;
    try {
      names = await this.of.files.names();
    } catch (err) {
      throw cannotRead(err);
    }
    return (
      names?.flatMap((name) => {
        const pid = SESSION_FILE.exec(name)?.[1];
        return pid === undefined ? [] : Number(pid);
      }) ?? null
    );
  }

  /**
   * A file that was there before the hub can be of a killed session, with a PID that another program
   * has by now. Only the start time tells, so nobody hears of it before that can be had.
   */
  private whoWaits(listed: readonly number[]): ReadonlySet<number> {
    const now = this.of.clock.elapsed();
    this.waiting ??= {
      pids: new Set(listed),
      until: now + WAIT_FOR_STARTED_MS,
    };
    const { pids, until } = this.waiting;
    const isOver = !this.of.processes.isStarting() || now >= until;
    // A file that comes back later is a new one.
    this.waiting.pids = new Set(
      isOver ? [] : listed.filter((pid) => pids.has(pid))
    );
    return this.waiting.pids;
  }

  private async open(
    pid: number,
    signal: AbortSignal
  ): Promise<SessionFile | null | 'no file'> {
    const file = await this.tryToOpen(pid, signal);
    if (file !== null) return file;
    await this.wait(AGAIN_AFTER_MS, signal);
    return this.tryToOpen(pid, signal);
  }

  /** null: it is there, and could not be read. */
  private async tryToOpen(
    pid: number,
    signal: AbortSignal
  ): Promise<SessionFile | null | 'no file'> {
    const { files, homes } = this.of;
    try {
      const found = await files.look(nameOf(pid));
      if (found === null) return 'no file';
      if (found.bytes > LARGEST_BYTES) return null;
      const content = await files.read(nameOf(pid), signal);
      return content === null ? 'no file' : parseFile(content, homes);
    } catch {
      // Which one is told by its PID. The error can hold the path.
      return null;
    }
  }

  /** How the last turn ended. null: the file says all that is known. */
  private async endOf(
    pid: number,
    file: SessionFile,
    signal: AbortSignal
  ): Promise<TurnEnd | null> {
    const watched = this.watch(pid, file);
    if (!isAtRest(file)) return null;
    const ask = async () => {
      const { agentId, since } = file;
      const asked = { agentId, since, isDialog: isDialog(file) };
      const last = await this.logs.lastMessage(pid, asked, signal);
      return last && endAfter(last, file, watched);
    };
    const end = await ask();
    if (end && end.is !== 'open') return end;
    if (!this.isNewDialog(file, watched)) return end;
    // Or the menu of the user would light up for a second, and a wait would not.
    await this.wait(LOOK_AGAIN_AFTER_MS, signal);
    return ask();
  }

  private watch(pid: number, file: SessionFile): Watched {
    const { startTime, status, since } = file;
    const now = this.of.clock.wall();
    const isInTurn =
      status === 'busy' || (status === 'waiting' && !isDialog(file));
    let watched = this.watched.get(pid);
    if (watched?.startTime !== startTime) {
      watched = {
        startTime,
        foundAtRest: isInTurn ? null : now,
        busySince: null,
        workedAt: null,
        lookedTwice: null,
      };
      this.watched.set(pid, watched);
    }
    if (status === 'busy') {
      watched.busySince = since;
      watched.workedAt = now;
    }
    // Whoever worked after the end of the turn has ended too.
    if (status === 'idle' || status === 'shell') watched.workedAt = null;
    return watched;
  }

  /** True once for each dialog that has just opened. */
  private isNewDialog(file: SessionFile, watched: Watched): boolean {
    const { since } = file;
    if (!isDialog(file) || since === null || watched.lookedTwice === since)
      return false;
    watched.lookedTwice = since;
    return this.of.clock.wall() - Date.parse(since) < YOUNG_MS;
  }

  private async wait(ms: number, signal: AbortSignal): Promise<void> {
    await new Promise<void>((resolve) => this.of.clock.after(ms, resolve));
    signal.throwIfAborted();
  }

  /** What is known of the held sessions that no file is about any more. */
  private missing(
    held: readonly HeldSession[],
    opened: readonly Opened[],
    started: ReadonlyMap<number, Started>
  ): Missing[] {
    const files = new Map(opened.map(({ pid, file }) => [pid, file]));
    return held.flatMap((session): Missing[] => {
      const { id, pid, startTime } = session;
      if (pid === null) return [];
      const file = files.get(pid);
      if (!file) return [{ id, process: this.whatIs(pid, startTime, started) }];
      return isOfAnother(session, file) ? [{ id, process: 'replaced' }] : [];
    });
  }

  /** The start time is known already. A process that ended since then is gone, and not unknown. */
  private whatIs(
    pid: number,
    inFile: string | null,
    started: ReadonlyMap<number, Started>
  ) {
    const { processes, platform } = this.of;
    return processIs({
      isThere: processes.isThere(pid),
      started: started.get(pid) ?? null,
      inFile,
      platform,
    });
  }
}

/** What the last message says about the turn that ended last. */
function endAfter(
  last: LastMessage,
  file: SessionFile,
  { busySince, workedAt, foundAtRest }: Watched
): TurnEnd {
  const { promptedAt, chatSince, startedAt } = file;
  const isNew = foundAtRest === null || last.at > foundAtRest;
  const isOfThisTurn = counts(last, [
    promptedAt,
    chatSince,
    startedAt,
    busySince,
  ]);
  // Somebody worked until this dialog opened, so it can be that he waits for it.
  const isHelperStopped =
    isDialog(file) &&
    last.is !== 'called' &&
    workedAt !== null &&
    workedAt > last.at + AFTERWARDS_MS;
  const is = isOfThisTurn && !isHelperStopped ? last.is : 'open';
  return { is, at: last.at, isNew };
}

const differ = (a: string | null, b: string | null) =>
  a !== null && b !== null && a !== b;

/**
 * Whether the file of its process is about another session now. Without a start time only the id of
 * the chat tells, and the one before would stay next to the new one.
 */
const isOfAnother = (session: HeldSession, file: SessionFile) =>
  differ(session.startTime, file.startTime) ||
  (session.startTime === null && differ(session.agentId, file.agentId));

/** Without its message, which has the path. */
function cannotRead(err: unknown): MControlError {
  const code = (err as NodeJS.ErrnoException | null)?.code;
  return new MControlError(
    'The session files of Claude Code cannot be listed. Look whether the folder `sessions` in its config folder can be opened.',
    typeof code === 'string' && /^E[A-Z]{1,20}$/.test(code)
      ? code
      : 'AGENT_FOLDER_NOT_READ'
  );
}
