import type { Clock } from './clock';

// Which file is the log of a session: the rule for its status and for its conversation. Each of the two has a
// finder and a memory of its own, so neither waits for the other.

/** Nothing else becomes a part of a path. */
const SESSION_ID = /^[A-Za-z0-9-]{8,64}$/;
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

/** What is asked of the folders with the logs. */
export interface FindFiles {
  /** The names below `projects`. null: there is no such folder. */
  folders(): Promise<readonly string[] | null>;
  /** null: nothing there has this name. A link is told as what it is, and not as what it leads to. */
  look(folder: string, name: string): Promise<LookedAt | null>;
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

/** What is remembered of the log of one session. */
export interface LogPlace {
  readonly name: string;
  folder: string | null;
  /** What the session was at when its log was looked for, and since when that goes on. */
  searched: { readonly since: string | null; readonly from: number } | null;
  /** When a newer one was looked for, in the last minute. */
  searches: number[];
}

/** Of a session that nobody has looked for. null: its id names no log. */
export const placeOf = (agentId: string | null): LogPlace | null =>
  agentId !== null && SESSION_ID.test(agentId)
    ? { name: `${agentId}.jsonl`, folder: null, searched: null, searches: [] }
    : null;

export class LogFinder {
  /** Of this read. */
  private folders: readonly string[] | null = null;
  private looks = 0;

  constructor(
    private readonly files: FindFiles,
    private readonly clock: Clock
  ) {}

  /** A read begins. */
  begin(): void {
    this.folders = null;
    this.looks = 0;
  }

  /** There are more folders than this read looks into. */
  get isCut(): boolean {
    return (this.folders?.length ?? 0) > MOST_LOOKS;
  }

  async find(
    known: LogPlace,
    asked: AskedFor,
    signal: AbortSignal
  ): Promise<LookedAt | null> {
    let best: LookedAt | null = null;
    if (known.folder !== null) {
      best = await this.files.look(known.folder, known.name);
      if (best && !isBehind(best, asked)) return best;
      if (!best) {
        // Claude Code moves it to another folder when it goes into a worktree.
        known.folder = null;
        known.searched = null;
      }
    }
    const now = this.clock.elapsed();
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
    this.folders ??= (await this.files.folders()) ?? [];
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
        const found = await this.files.look(folder, known.name);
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

/** The session did something after this was written, so it can be that another log has it. */
const isBehind = ({ changedAt }: LookedAt, { since }: AskedFor) =>
  since !== null && Date.parse(since) > changedAt + BEFORE_MS;

/** Of two logs with one name, the one that somebody writes to. */
const isBetter = (one: LookedAt, other: LookedAt) =>
  one.isFile === other.isFile ? one.changedAt > other.changedAt : one.isFile;
