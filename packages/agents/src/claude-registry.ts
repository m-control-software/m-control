import { MControlError } from '@m-control/core';
import {
  folderIn,
  isAtRest,
  isDialog,
  parseFile,
  readingOf,
  type SessionFile,
  type TurnEnd,
} from './claude-file';
import {
  ClaudeConversations,
  type ConversationsOf,
} from './claude-conversations';
import { counts, type LastMessage } from './claude-log';
import { ClaudeLogs, type LogFiles, type LogNotRead } from './claude-logs';
import type { Found, HeldSession, Missing, NotRead, Reading } from './facts';
import { Patience } from './patience';
import { type Processes, processIs, type Started } from './processes';
import type { Clock, Source } from './sources';
import type { SessionProcess } from './window';

/** Only these are session files. The `.key` files next to them hold credentials. */
const SESSION_FILE = /^([1-9]\d{0,9})\.json$/;
const nameOf = (pid: number) => `${pid}.json`;

const LARGEST_BYTES = 64 * 1024;
/** Claude Code can be writing the file right now. */
const AGAIN_AFTER_MS = 50;
/** So much later than its session file a log can be, with room to spare. */
const LOOK_AGAIN_AFTER_MS = 400;
const YOUNG_MS = 1000;
/** A dialog that opens so soon after a message belongs to it. A read a second would miss what is between. */
const SOON_MS = 1000;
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

export interface RegistryOf extends Pick<Source, 'name' | 'profile' | 'label'> {
  readonly files: SessionFiles;
  readonly logs: LogFiles;
  /** The end of the log of this process is not known. Told once for each session and word. */
  onLogNotRead(pid: number, because: LogNotRead): void;
  /** null: nobody reads a conversation here. */
  readonly conversations: Omit<ConversationsOf, 'clock'> | null;
  readonly processes: Processes;
  /** What all profiles of a hub share. Without it, this one has its own. */
  readonly patience?: Patience;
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
  /** When it was first read. An answer from before that is no news. */
  readonly foundAt: number;
  /** Since when the last turn that was read had been running. */
  busySince: string | null;
  /** Whether something worked at the last read that says so: a turn, or a helper after it. */
  isAtWork: boolean;
  /** The dialog whose log was looked at twice. */
  lookedTwice: string | null;
}

/** The sessions of one profile of Claude Code, from the files that it keeps for those that run. */
export function claudeRegistry(of: RegistryOf): Source {
  const registry = new Registry(of);
  const { name, profile, label, clock } = of;
  // With nothing of the registry, so that neither can hold up the other.
  const conversations =
    of.conversations && new ClaudeConversations({ ...of.conversations, clock });
  return {
    name,
    agent: 'claude',
    profile,
    label,
    kind: 'registry',
    perProcess: 'one',
    everyMs: 1000,
    limitMs: 5000,
    freshMs: 10_000,
    read: (signal, held) => registry.read(signal, held),
    folder: (process, signal) => registry.folder(process, signal),
    ...(conversations && {
      conversation: (asked, signal) => conversations.read(asked, signal),
    }),
  };
}

class Registry {
  /** The files of the first look that nobody was told of yet. null: there was no look. */
  private waiting: { pids: Set<number>; readonly until: number } | null = null;

  private readonly files: SessionFiles;
  private readonly logs: ClaudeLogs;
  private readonly watched = new Map<number, Watched>();

  constructor(private readonly of: RegistryOf) {
    const { name, clock, onLogNotRead: onNotRead } = of;
    const { patience = new Patience(clock) } = of;
    this.files = filesWith(patience, name, of.files);
    const files = logsWith(patience, name, of.logs);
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

  /** Read anew each time, and held by nobody. It never throws: an error can have the path of the file. */
  async folder(
    { pid, startTime }: SessionProcess,
    signal: AbortSignal
  ): Promise<string | null> {
    // With the patience of every other read: a file that hangs costs the answer to this one request.
    const { files } = this;
    try {
      const found = await files.look(nameOf(pid));
      if (found === null || found.bytes > LARGEST_BYTES) return null;
      const content = await files.read(nameOf(pid), signal);
      const its = content === null ? null : folderIn(content);
      // Another process can have got the PID, and its file is there instead.
      return its?.startTime === startTime ? its.folder : null;
    } catch {
      return null;
    }
  }

  private async list(): Promise<number[] | null> {
    let names: readonly string[] | null;
    try {
      names = await this.files.names();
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
    const { files } = this;
    try {
      const found = await files.look(nameOf(pid));
      if (found === null) return 'no file';
      if (found.bytes > LARGEST_BYTES) return null;
      const content = await files.read(nameOf(pid), signal);
      return content === null ? 'no file' : parseFile(content, this.of.homes);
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
      return this.logs.lastMessage(pid, asked, signal);
    };
    let last = await ask();
    // A log is later than its session file. Without a second look the menu of the user would light up for
    // a second, and a wait would not.
    const isClear =
      last !== null &&
      last.is !== 'open' &&
      endAfter(last, file, watched).is !== 'open';
    if (!isClear && this.isNewDialog(file, watched)) {
      await this.wait(LOOK_AGAIN_AFTER_MS, signal);
      last = await ask();
    }
    return last && endAfter(last, file, watched);
  }

  private watch(pid: number, file: SessionFile): Watched {
    const { startTime, status, since } = file;
    let watched = this.watched.get(pid);
    if (watched?.startTime !== startTime) {
      watched = {
        startTime,
        foundAt: this.of.clock.wall(),
        busySince: null,
        isAtWork: false,
        lookedTwice: null,
      };
      this.watched.set(pid, watched);
    }
    if (status === 'busy') {
      watched.busySince = since;
      watched.isAtWork = true;
    }
    if (status === 'idle' || status === 'shell') watched.isAtWork = false;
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
  { busySince, isAtWork, foundAt }: Watched
): TurnEnd {
  const { promptedAt, chatSince, startedAt, since } = file;
  const isNew = last.at > foundAt;
  const times = [promptedAt, chatSince, startedAt, busySince];
  if (!counts(last, times)) return { is: 'open', at: last.at, isNew };
  const is = isDialog(file) ? whatDialogIs(last, since, isAtWork) : last.is;
  return { is, at: last.at, isNew };
}

/**
 * Whether the last message explains a dialog: as a wait (`called`), or as a menu that opened after the
 * turn. `open`: it does not.
 */
function whatDialogIs(
  last: LastMessage,
  since: string | null,
  isAtWork: boolean
): LastMessage['is'] {
  const later = since === null ? null : Date.parse(since) - last.at;
  // What opened before the turn ended did not wait for its end.
  if (last.is === 'called' || (later !== null && later < 0)) return 'called';
  const isSoon = later !== null && later <= SOON_MS;
  // A turn that no read saw: it had just begun, or went on. A terminal on Windows writes the line of a
  // call only after the answer of the user.
  if (last.is === 'open') return isSoon ? 'called' : 'open';
  // Something worked until long after the end, such as a helper, and can be waiting for this dialog.
  return isSoon || !isAtWork ? last.is : 'open';
}

/** The files of one profile. Its list has only the limit of the whole read: nothing can be shown without it. */
function filesWith(
  patience: Patience,
  profile: string,
  files: SessionFiles
): SessionFiles {
  const key = (name: string) => `${profile} ${name}`;
  return {
    names: () => files.names(),
    look: (name) => patience.wait(key(name), () => files.look(name)),
    read: (name, signal) =>
      patience.wait(key(name), () => files.read(name, signal)),
  };
}

function logsWith(
  patience: Patience,
  profile: string,
  logs: LogFiles
): LogFiles {
  const key = (...names: string[]) => [profile, 'log', ...names].join(' ');
  return {
    folders: () => patience.wait(key(), () => logs.folders()),
    look: (folder, name) =>
      patience.wait(key(folder, name), () => logs.look(folder, name)),
    readEnd: (folder, name, bytes) =>
      patience.wait(key(folder, name), () => logs.readEnd(folder, name, bytes)),
  };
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
