import { type LastMessage, lastMessageIn } from './claude-log';
import type { Clock } from './sources';

// Which log belongs to a session, and when its end is read. It is the chat of the user: all that
// leaves this file is a LastMessage, and of a fault one word.

/** Nothing else becomes a part of a path. */
const SESSION_ID = /^[A-Za-z0-9-]{8,64}$/;
/** An answer of some 60,000 tokens, which is longer than people read. */
const END_BYTES = 256 * 1024;
/** Into so many folders one read looks. That many take about 0.1 s. */
const MOST_LOOKS = 2000;
/** For so long after a session did something, a log that is not there is looked for. */
const SEARCH_MS = 5000;
/** So often in a minute a newer log than the one that is known is looked for. Two changes of a session take it. */
const MOST_SEARCHES = 12;
const MINUTE_MS = 60_000;
/** A dialog that has just opened is looked for twice: see `endOf()` in claude-registry.ts. */
const YOUNG_MS = 1000;
/** A log can be written by so much before its session file. */
const BEFORE_MS = 1000;

/**
 * Why the end of a log is not known, as one word for the log of the hub.
 *
 * - `not-opened`: something there cannot be listed, looked at or read.
 * - `no-file`: it is a link, a pipe or a folder.
 * - `too-long`: no message is in the last 256 kB.
 * - `too-many-folders`: it is in none of the first 2,000, and there are more.
 */
export type LogNotRead =
  | 'not-opened'
  | 'no-file'
  | 'too-long'
  | 'too-many-folders';

/** The logs in a config folder of Claude Code. Nothing here writes to one. */
export interface LogFiles {
  /** The names below `projects`. null: there is no such folder. */
  folders(): Promise<readonly string[] | null>;
  /** null: nothing there has this name. A link is told as what it is, and not as what it leads to. */
  look(folder: string, name: string): Promise<LookedAt | null>;
  /** The last bytes of it, and whether that is all of it. null: it is not there any more. */
  readEnd(
    folder: string,
    name: string,
    bytes: number
  ): Promise<{ readonly text: string; readonly isWhole: boolean } | null>;
}

export interface LookedAt {
  readonly isFile: boolean;
  readonly bytes: number;
  /** In ms since 1970. */
  readonly changedAt: number;
}

/** What its session file says of a session whose log is asked for. */
export interface AskedFor {
  readonly agentId: string | null;
  /** Since when the session is as it is. */
  readonly since: string | null;
  /** The agent can be waiting for the user, so this one is never put off. */
  readonly isDialog: boolean;
}

/** What is kept of the log of one session. */
interface Known {
  readonly agentId: string;
  folder: string | null;
  /** What the session was at when its log was looked for, and since when that goes on. */
  searched: { readonly since: string | null; readonly from: number } | null;
  /** When a newer one was looked for, in the last minute. */
  searches: number[];
  read: (LookedAt & { readonly message: LastMessage | null }) | null;
  readonly told: Set<LogNotRead>;
}

export class ClaudeLogs {
  /** By process. */
  private readonly known = new Map<number, Known>();
  /** Of this read. */
  private folders: readonly string[] | null = null;
  private looks = 0;
  /** Said once, and not for each session: it is about the folder. */
  private isToldOfFolders = false;

  constructor(
    private readonly of: {
      readonly files: LogFiles;
      readonly clock: Clock;
      /** Once for each session and word, and `too-many-folders` once at all. */
      onNotRead(pid: number, because: LogNotRead): void;
    }
  ) {}

  /** A read begins, and these are the processes that have a session file. */
  begin(pids: readonly number[]): void {
    const listed = new Set(pids);
    this.folders = null;
    this.looks = 0;
    for (const pid of this.known.keys())
      if (!listed.has(pid)) this.known.delete(pid);
  }

  /** The last message in the log of this session. null: nothing is known of one. */
  async lastMessage(
    pid: number,
    asked: AskedFor,
    signal: AbortSignal
  ): Promise<LastMessage | null> {
    const known = this.logOf(pid, asked.agentId);
    if (!known) return null;
    const tell = (because: LogNotRead) => {
      if (!known.told.has(because)) this.of.onNotRead(pid, because);
      known.told.add(because);
      return null;
    };
    try {
      const found = await this.find(known, asked, signal);
      if (!found || known.folder === null) {
        const isCut = (this.folders?.length ?? 0) > MOST_LOOKS;
        if (!isCut || this.isToldOfFolders) return null;
        this.isToldOfFolders = true;
        return tell('too-many-folders');
      }
      if (!found.isFile) return tell('no-file');
      const { read } = known;
      if (read?.bytes === found.bytes && read.changedAt === found.changedAt)
        return read.message;
      const end = await this.of.files.readEnd(
        known.folder,
        nameOf(known),
        END_BYTES
      );
      if (!end) return null;
      const message = lastMessageIn(end.text, end.isWhole);
      known.read = { ...found, message };
      return message ?? (end.isWhole ? null : tell('too-long'));
    } catch {
      signal.throwIfAborted();
      // The error can hold the path.
      return tell('not-opened');
    }
  }

  private logOf(pid: number, agentId: string | null): Known | null {
    if (agentId === null || !SESSION_ID.test(agentId)) {
      this.known.delete(pid);
      return null;
    }
    const before = this.known.get(pid);
    if (before?.agentId === agentId) return before;
    const known: Known = {
      agentId,
      folder: null,
      searched: null,
      searches: [],
      read: null,
      told: new Set(),
    };
    this.known.set(pid, known);
    return known;
  }

  private async find(
    known: Known,
    asked: AskedFor,
    signal: AbortSignal
  ): Promise<LookedAt | null> {
    let best: LookedAt | null = null;
    if (known.folder !== null) {
      best = await this.of.files.look(known.folder, nameOf(known));
      if (best && !isBehind(best, asked)) return best;
      if (!best) {
        // Claude Code moves it to another folder when it goes into a worktree.
        known.folder = null;
        known.searched = null;
      }
    }
    const now = this.of.clock.elapsed();
    const before = known.searched;
    // A session has no log before its first prompt, and its log does not change with a menu. So nobody
    // looks for another one all the time.
    const isNew = !before || before.since !== asked.since;
    if (!isNew && now - before.from >= SEARCH_MS) return best;
    known.searches = known.searches.filter((at) => now - at < MINUTE_MS);
    const isSpent = best !== null && known.searches.length >= MOST_SEARCHES;
    // The wrong log could hide a wait.
    const isYoung = isNew || now - before.from < YOUNG_MS;
    if (isSpent && !(asked.isDialog && isYoung)) return best;
    this.folders ??= (await this.of.files.folders()) ?? [];
    const folders = this.folders.slice(0, MOST_LOOKS);
    const isFull = this.looks > 0 && this.looks + folders.length > MOST_LOOKS;
    if (isFull && !asked.isDialog) return best;

    if (isNew) known.searched = { since: asked.since, from: now };
    if (best) known.searches.push(now);
    let fault: { error: unknown } | null = null;
    for (const folder of folders) {
      signal.throwIfAborted();
      this.looks += 1;
      try {
        const found = await this.of.files.look(folder, nameOf(known));
        if (!found || (best && !isBetter(found, best))) continue;
        best = found;
        known.folder = folder;
      } catch (error) {
        fault = { error };
      }
    }
    if (!best && fault) throw fault.error;
    return best;
  }
}

const nameOf = ({ agentId }: Known) => `${agentId}.jsonl`;

/** The session did something after this was written, so it can be that another log has it. */
const isBehind = ({ changedAt }: LookedAt, { since }: AskedFor) =>
  since !== null && Date.parse(since) > changedAt + BEFORE_MS;

/** Of two logs with one name, the one that somebody writes to. */
const isBetter = (one: LookedAt, other: LookedAt) =>
  one.isFile === other.isFile ? one.changedAt > other.changedAt : one.isFile;
