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
const AGAIN_AFTER_MS = 5000;

/**
 * Why the end of a log is not known, as one word for the log of the hub.
 *
 * - `not-opened`: something there cannot be listed, looked at or read.
 * - `no-file`: it is a link, a pipe or a folder.
 * - `too-long`: no message is in the last 256 kB.
 */
export type LogNotRead = 'not-opened' | 'no-file' | 'too-long';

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
  /** In ms. Only compared. */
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
  /** The last search that found nothing. null: look for it at the next read. */
  searched: { readonly since: string | null; readonly at: number } | null;
  read: (LookedAt & { readonly message: LastMessage | null }) | null;
  readonly told: Set<LogNotRead>;
}

export class ClaudeLogs {
  /** By process. */
  private readonly known = new Map<number, Known>();
  /** Of this read. */
  private folders: readonly string[] | null = null;
  private looks = 0;

  constructor(
    private readonly of: {
      readonly files: LogFiles;
      readonly clock: Clock;
      /** Once for each session and word. */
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
      if (!found || known.folder === null) return null;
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
    let wasThere = false;
    if (known.folder !== null) {
      const found = await this.of.files.look(known.folder, nameOf(known));
      if (found) return found;
      // Claude Code moves it to another folder when it goes into a worktree.
      wasThere = true;
      known.folder = null;
    }
    if (!this.isDue(known, asked)) return null;
    this.folders ??= (await this.of.files.folders()) ?? [];
    const folders = this.folders.slice(0, MOST_LOOKS);
    const isFull = this.looks > 0 && this.looks + folders.length > MOST_LOOKS;
    if (isFull && !asked.isDialog) return null;

    // For a search that fails too.
    known.searched = { since: asked.since, at: this.of.clock.elapsed() };
    let best: LookedAt | null = null;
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
    // While it moves, it can be in neither of the two.
    if (best || wasThere) known.searched = null;
    if (!best && fault) throw fault.error;
    return best;
  }

  /** A session without a turn has no log yet, so nobody looks for it all the time. */
  private isDue({ searched }: Known, { since, isDialog }: AskedFor): boolean {
    if (!searched) return true;
    const isNew = since !== searched.since;
    if (isDialog && isNew) return true;
    const isLongAgo = this.of.clock.elapsed() - searched.at >= AGAIN_AFTER_MS;
    return isLongAgo && (isNew || isDialog || since === null);
  }
}

const nameOf = ({ agentId }: Known) => `${agentId}.jsonl`;

/** Of two logs with one name, the one that somebody writes to. */
const isBetter = (one: LookedAt, other: LookedAt) =>
  one.isFile === other.isFile ? one.changedAt > other.changedAt : one.isFile;
