import { computed, signal } from '@angular/core';
import {
  type ConversationEntry,
  type ConversationQuery,
  ERROR_STATUS,
  ROUTES,
  SessionConversation,
} from '@m-control/contracts';

/**
 * The conversation of the one session that is open. It asks the hub for it, follows it, and has the only copy
 * of its text on the page: `close()` drops that. `Hub` makes it, and tells it what the stream says.
 *
 * One request at a time. So no answer comes out of order, and nothing is asked that the next answer would make old.
 */

/** Why there is nothing, or nothing new. `reading`: nobody has answered yet. */
export type Reason =
  | 'reading'
  | 'no-conversation'
  | 'not-yet'
  | 'not-now'
  | 'fault'
  | 'not-allowed'
  | 'gone';

/** What came of one request. `no-answer`: the state of the hub says the rest. */
export type Answer =
  | SessionConversation
  | 'fault'
  | 'not-allowed'
  | 'not-found'
  | 'no-answer';

/** What it has to know of the page and its hub. */
export interface Link {
  ask(query: ConversationQuery): Promise<Answer>;
  /** The hub answers and the page is shown. */
  canAsk(): boolean;
  /** The session as the board has it. null: it is not there any more. */
  session(): { status: string } | null;
}

const EVERY_MS = 2000;
const NOT_YET_MS = 10_000;
const NOT_NOW_MS = [2000, 4000, 8000, 30_000];
const MOST_ENTRIES = 2000;
const NONE: readonly ConversationEntry[] = [];
/** How often it looks for the last prompt by itself. After that, the reader decides. */
const TRIES_FOR_THE_PROMPT = 3;
/** One press can meet parts of a log in which nobody said anything. */
const TRIES_FOR_OLDER = 10;

export class Conversation {
  private readonly all = signal(NONE);
  private readonly reason = signal<Reason | null>('reading');
  private readonly older = signal<string | null>(null);
  /** What it asks older ones for: the last prompt, by itself, or anything that the reader has not seen. */
  private readonly looksFor = signal<'prompt' | 'something' | null>(null);
  readonly entries = this.all.asReadonly();
  /** null: the last answer had the conversation. */
  readonly why = this.reason.asReadonly();
  /** There is more before the first entry. */
  readonly hasOlder = computed(() => this.older() !== null);
  readonly isAskingOlder = computed(() => this.looksFor() !== null);

  /** The view sets it: the end of the text is on the screen, so nobody loses a place when it begins anew. */
  isAtEnd = true;

  private newer: string | null = null;
  private isBusy = false;
  /** The session has changed since the last request. */
  private isNews = false;
  /** Nothing comes any more. What is older can still be asked for. */
  private isOver = false;
  private isClosed = false;
  private failures = 0;
  private olderTries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    readonly session: string,
    private readonly link: Link
  ) {
    void this.ask();
  }

  // ----- What the view does -----

  askOlder(): void {
    if (this.isClosed || this.older() === null || this.isAskingOlder()) return;
    this.lookFor('something', TRIES_FOR_OLDER);
    void this.ask();
  }

  close(): void {
    this.isClosed = true;
    this.end(null);
  }

  // ----- What the hub says -----

  /** The stream has said something about this session, or the hub and the page are back. */
  changed(): void {
    this.isNews = true;
    // After a failure it waits, whatever happens: each try costs the hub as much as the one before.
    if (this.failures === 0) void this.ask();
  }

  /** It was taken off the board, or this browser may not see it any more. */
  gone(): void {
    if (!this.isClosed) this.end('gone');
  }

  // ----- Asking -----

  private lookFor(what: 'prompt' | 'something' | null, tries = 0): void {
    this.looksFor.set(what);
    this.olderTries = tries;
  }

  private end(why: Reason | null): void {
    clearTimeout(this.timer);
    this.isOver = true;
    this.begin(NONE, null, null);
    this.lookFor(null);
    this.reason.set(why);
  }

  private askIn(ms: number): void {
    clearTimeout(this.timer);
    if (!this.isClosed) this.timer = setTimeout(() => void this.ask(), ms);
  }

  /** The one place that asks. */
  private async ask(): Promise<void> {
    if (this.isBusy || this.isClosed) return;
    const before = this.isAskingOlder() ? this.older() : null;
    if (before === null && this.isOver) return;
    if (!this.link.canAsk()) return this.askIn(EVERY_MS);
    clearTimeout(this.timer);
    this.isBusy = true;
    this.isNews = false;
    // Read before the request: what the session says at its end is in the log then.
    const hasEnded = this.link.session()?.status === 'ended';
    const { session, newer } = this;
    const answer = await this.link.ask({
      session,
      ...(before !== null && { before }),
      ...(before === null && newer !== null && { after: newer }),
    });
    this.isBusy = false;
    if (this.isClosed || this.reason() === 'gone') return;
    const pause = this.take(answer, before !== null);
    if (pause === null) return;
    if (hasEnded && answer !== 'no-answer' && pause === EVERY_MS)
      this.isOver = true;
    const isSoon = this.isAskingOlder() || (this.isNews && this.failures === 0);
    this.askIn(isSoon ? 0 : pause);
  }

  /** Gives after how long it asks again. null: never. */
  private take(answer: Answer, isOlder: boolean): number | null {
    switch (answer) {
      case 'no-answer':
        return EVERY_MS;
      case 'fault':
        return this.fail('fault');
      case 'not-allowed':
        this.end('not-allowed');
        return null;
      case 'not-found':
        // While it is on the board, it is this screen that may not read it.
        this.end(this.link.session() ? 'not-allowed' : 'gone');
        return null;
    }
    switch (answer.readable) {
      case 'not-now':
        return this.fail('not-now');
      case 'no-conversation':
        this.end('no-conversation');
        return null;
      case 'not-yet':
        this.failures = 0;
        this.lookFor(null);
        // What was read before is of a log that is gone.
        this.begin(NONE, null, null);
        this.reason.set('not-yet');
        return NOT_YET_MS;
      case 'yes':
        this.failures = 0;
        this.reason.set(null);
        return this.add(answer, isOlder);
    }
  }

  private fail(why: 'not-now' | 'fault'): number {
    this.lookFor(null);
    this.reason.set(why);
    return NOT_NOW_MS[Math.min(this.failures++, NOT_NOW_MS.length - 1)];
  }

  private begin(
    entries: readonly ConversationEntry[],
    older: string | null,
    newer: string | null
  ): void {
    this.all.set(entries);
    this.older.set(older);
    this.newer = newer;
  }

  private add(answer: SessionConversation, isOlder: boolean): number {
    const { entries, older, newer, reset, more } = answer;
    if (reset || (!isOlder && this.newer === null)) {
      this.begin(entries, older, newer);
      if (older === null || hasPrompt(entries)) this.lookFor(null);
      else this.lookFor('prompt', TRIES_FOR_THE_PROMPT);
      return EVERY_MS;
    }
    if (isOlder) {
      if (entries.length > 0) this.all.update((all) => [...entries, ...all]);
      this.older.set(older);
      this.olderTries -= 1;
      const isFound =
        this.looksFor() === 'prompt' ? hasPrompt(entries) : entries.length > 0;
      if (older === null || isFound || this.olderTries === 0)
        this.lookFor(null);
      return EVERY_MS;
    }
    this.newer = newer ?? this.newer;
    if (entries.length > 0) this.all.update((all) => [...all, ...entries]);
    if (more) return 0;
    if (
      entries.length > 0 &&
      this.all().length > MOST_ENTRIES &&
      this.isAtEnd
    ) {
      // The next answer takes the place of what is there, so the text does not go away meanwhile.
      this.newer = null;
      return 0;
    }
    return EVERY_MS;
  }
}

const hasPrompt = (entries: readonly ConversationEntry[]) =>
  entries.some((one) => one.kind === 'said' && one.by === 'user');

/** The hub gives a read two seconds, and lets some others go first. */
const LIMIT_MS = 10_000;

/** One request. The address has an id and a place, and never a text. */
export async function askConversation(
  query: ConversationQuery,
  credential: string,
  pageAddress: string,
  ask: typeof fetch
): Promise<Answer> {
  const { path, method } = ROUTES.sessionConversation;
  const address = new URL(path, pageAddress);
  for (const [name, value] of Object.entries(query))
    if (value !== undefined) address.searchParams.set(name, value);
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), LIMIT_MS);
  try {
    const answer = await ask(address, {
      method,
      headers: { authorization: `Bearer ${credential}` },
      cache: 'no-store',
      signal: stop.signal,
    });
    switch (answer.status) {
      // The stream says in a moment that this browser is out.
      case ERROR_STATUS.NOT_SIGNED_IN:
        return 'no-answer';
      case ERROR_STATUS.NOT_ALLOWED:
        return 'not-allowed';
      case ERROR_STATUS.NOT_FOUND:
        return 'not-found';
    }
    if (!answer.ok) return 'fault';
    // The error of a parse quotes what it has read, so nobody gets it.
    const read = SessionConversation.safeParse(await answer.json());
    return read.success ? read.data : 'fault';
  } catch {
    return 'no-answer';
  } finally {
    clearTimeout(limit);
  }
}
