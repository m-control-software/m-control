import {
  type AskedFor,
  type FindFiles,
  LogFinder,
  type LogPlace,
  type LookedAt,
  placeOf,
} from './claude-find';
import { type LastMessage, lastMessageIn } from './claude-log';
import type { Clock } from './sources';

export type { AskedFor } from './claude-find';

// Which log belongs to a session, and when its end is read. It is the chat of the user: all that
// leaves this file is a LastMessage, and of a fault one word.

/** An answer of some 60,000 tokens, which is longer than people read. */
const END_BYTES = 256 * 1024;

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
export interface LogFiles extends FindFiles {
  /** The last bytes of it, and whether that is all of it. null: it is not there any more. */
  readEnd(
    folder: string,
    name: string,
    bytes: number
  ): Promise<{ readonly text: string; readonly isWhole: boolean } | null>;
}

/** What is kept of the log of one session. */
interface Known extends LogPlace {
  read: (LookedAt & { readonly message: LastMessage | null }) | null;
  readonly told: Set<LogNotRead>;
}

export class ClaudeLogs {
  /** By process. */
  private readonly known = new Map<number, Known>();
  private readonly finder: LogFinder;
  /** Said once, and not for each session: it is about the folder. */
  private isToldOfFolders = false;

  constructor(
    private readonly of: {
      readonly files: LogFiles;
      readonly clock: Clock;
      /** Once for each session and word, and `too-many-folders` once at all. */
      onNotRead(pid: number, because: LogNotRead): void;
    }
  ) {
    this.finder = new LogFinder(of.files, of.clock);
  }

  /** A read begins, and these are the processes that have a session file. */
  begin(pids: readonly number[]): void {
    const listed = new Set(pids);
    this.finder.begin();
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
      const found = await this.finder.find(known, asked, signal);
      if (!found || known.folder === null) {
        if (!this.finder.isCut || this.isToldOfFolders) return null;
        this.isToldOfFolders = true;
        return tell('too-many-folders');
      }
      if (!found.isFile) return tell('no-file');
      const { read } = known;
      if (read?.bytes === found.bytes && read.changedAt === found.changedAt)
        return read.message;
      const end = await this.of.files.readEnd(
        known.folder,
        known.name,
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
    const place = placeOf(agentId);
    if (!place) {
      this.known.delete(pid);
      return null;
    }
    const before = this.known.get(pid);
    if (before?.name === place.name) return before;
    const known: Known = { ...place, read: null, told: new Set() };
    this.known.set(pid, known);
    return known;
  }
}
