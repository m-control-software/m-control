import { createHash } from 'crypto';
import type { ConversationEntry } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { entriesIn, LIMITS, textOf } from './claude-conversation';
import {
  type FindFiles,
  LogFinder,
  type LogPlace,
  type LookedAt,
  placeOf,
} from './claude-find';
import {
  type ConversationAnswer,
  type ConversationAsked,
  type ConversationPart,
  withoutEntries,
} from './conversation';
import type { Clock } from './clock';

// A part of the log of a session for one request. A log is lines that are only added, so a place in it is a
// number of bytes. Nothing of it is kept here but the folder that it is in.

const KB = 1024;
const MB = 1024 * KB;
/** What one request may cost, in bytes. Only a test has other ones, to be quick. */
export interface Sizes {
  /** Read at once, and parsed before others get the thread. */
  readonly part: number;
  /** Parsed for one request. One line alone can have more. */
  readonly parsed: number;
  /** The largest line that is parsed. A prompt with three pictures has 2 MB. */
  readonly line: number;
  /** Looked through for the end of a line that is not parsed. */
  readonly lookedThrough: number;
}
export const SIZES: Sizes = {
  part: 256 * KB,
  parsed: 2 * MB,
  line: 8 * MB,
  lookedThrough: 16 * MB,
};
/** Parsing takes long only for what is nested: 8 MB of brackets take half a second. */
const DEEPEST = 64;
/**
 * What a line counts at least, in bytes. Each one is work, also an empty one: without this, one request
 * would go through all of a log of blank lines.
 */
const LEAST_OF_A_LINE = 64;
/** So many sessions are remembered with their folder. */
const MOST_KNOWN = 100;

const LINE_END = 10;

/** The logs in a config folder of Claude Code, for a conversation. Nothing here writes to one. */
export interface ConversationFiles extends FindFiles {
  /** So many bytes at this place, or fewer at the end of the file. null: it is not there any more. */
  readAt(
    folder: string,
    name: string,
    from: number,
    bytes: number
  ): Promise<Buffer | null>;
}

export interface ConversationsOf {
  readonly files: ConversationFiles;
  readonly clock: Clock;
  /** Lets everything else of the hub run that waits for the thread. */
  giveBack(): Promise<void>;
  readonly sizes?: Sizes;
}

/** A place in a log. `isInside`: of a line that is too large, and whose other end was not found yet. */
interface Place {
  readonly at: number;
  readonly isInside: boolean;
}

/** What was read in one direction. */
interface Found {
  readonly entries: ConversationEntry[];
  /** Where it stopped. */
  readonly to: Place;
  /** There is more in this direction. */
  readonly isMore: boolean;
}

/** The log is not what it was when it was looked at. */
class LogChanged extends MControlError {
  constructor(readonly isGone: boolean) {
    super('The log has changed while it was read. Ask again.', 'LOG_CHANGED');
  }
}

export class ClaudeConversations {
  /** By the id of the session. The one that was asked for last is the last. */
  private readonly known = new Map<string, LogPlace>();
  private readonly finder: LogFinder;

  constructor(private readonly of: ConversationsOf) {
    this.finder = new LogFinder(of.files, of.clock);
  }

  /** It never throws but when the signal says so, and nothing that is thrown has a word of the log. */
  async read(
    asked: ConversationAsked,
    signal: AbortSignal
  ): Promise<ConversationAnswer> {
    try {
      const log = this.logOf(asked);
      if (!log) return answer(withoutEntries('not-yet'));
      this.finder.begin();
      const { agentId, since } = asked;
      const found = await this.finder.find(
        log,
        { agentId, since, isDialog: true },
        signal
      );
      if (!found || log.folder === null)
        return answer(
          withoutEntries('not-yet'),
          this.finder.isCut ? 'too-many-folders' : null
        );
      if (!found.isFile) return answer(withoutEntries('not-yet'), 'no-file');
      const { files, giveBack, sizes = SIZES } = this.of;
      const window = new Window(
        {
          readAt: files.readAt.bind(files, log.folder, log.name),
          giveBack,
          signal,
          sizes,
        },
        found
      );
      return answer(await partOf(window, asked, cursorsFor(asked, log.folder)));
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof LogChanged && error.isGone)
        return answer(withoutEntries('not-yet'));
      // The error can hold the path.
      return answer(withoutEntries('not-now'), 'not-opened');
    }
  }

  private logOf({ id, agentId }: ConversationAsked): LogPlace | null {
    const place = placeOf(agentId);
    const before = this.known.get(id);
    this.known.delete(id);
    if (!place) return null;
    const log = before?.name === place.name ? before : place;
    this.known.set(id, log);
    const [oldest] = this.known.keys();
    if (this.known.size > MOST_KNOWN) this.known.delete(oldest);
    return log;
  }
}

const answer = (
  part: ConversationPart,
  because: ConversationAnswer['because'] = null
): ConversationAnswer => ({ part, because });

async function partOf(
  window: Window,
  { before, after }: ConversationAsked,
  cursors: Cursors
): Promise<ConversationPart> {
  const place = cursors.placeOf(after ?? before);
  const isGood = place !== null && (await window.fits(place));
  if (isGood && after !== null) {
    const { entries, to, isMore } = await window.forwards(place);
    return {
      readable: 'yes',
      reset: false,
      entries,
      more: isMore,
      older: place.at === 0 ? null : after,
      newer: cursors.of(to),
    };
  }
  const end = isGood ? place : await window.end();
  const { entries, to, isMore } = await window.backwards(end);
  return {
    readable: 'yes',
    reset: !isGood,
    entries,
    more: false,
    older: isMore ? cursors.of(to) : null,
    newer: cursors.of(end),
  };
}

interface Cursors {
  of(place: Place): string;
  /** null: it is no cursor of this log. */
  placeOf(cursor: string | null): Place | null;
}

/**
 * A cursor is a digest and a place. The digest says which log it is good for, and whether the place is
 * inside of a line, so that a client cannot be given the half of one for a whole. It is no secret.
 */
function cursorsFor(
  { hubId, agentId }: ConversationAsked,
  folder: string
): Cursors {
  const digest = (isInside: boolean) =>
    createHash('sha256')
      .update(JSON.stringify([hubId, agentId, folder, isInside]))
      .digest('hex')
      .slice(0, 8);
  return {
    of: ({ at, isInside }) => `${digest(isInside)}.${at}`,
    placeOf(cursor) {
      const [, sent, at] =
        /^([0-9a-f]{8})\.(\d{1,15})$/.exec(cursor ?? '') ?? [];
      const isInside = [false, true].find((is) => digest(is) === sent);
      return isInside === undefined ? null : { at: Number(at), isInside };
    },
  };
}

/** One log for one request, as large as it was when it was looked at. */
class Window {
  private readonly size: number;

  constructor(
    private readonly of: {
      readAt(from: number, bytes: number): Promise<Buffer | null>;
      giveBack(): Promise<void>;
      readonly signal: AbortSignal;
      readonly sizes: Sizes;
    },
    { bytes }: LookedAt
  ) {
    this.size = bytes;
  }

  /** Whether the log has this place. */
  async fits({ at, isInside }: Place): Promise<boolean> {
    if (at > this.size) return false;
    // At the end, nothing is opened: that is what a page asks for every two seconds.
    if (isInside || at === 0 || at === this.size) return true;
    return (await this.part(at - 1, at))[0] === LINE_END;
  }

  /** Behind the last line that is whole. */
  async end(): Promise<Place> {
    for (let to = this.size; to > 0; ) {
      const from = Math.max(0, to - this.of.sizes.part);
      const found = (await this.part(from, to)).lastIndexOf(LINE_END);
      if (found >= 0) return { at: from + found + 1, isInside: false };
      // A line of so many bytes that is still being written. Nobody has seen one.
      if (this.size - from >= this.of.sizes.lookedThrough)
        throw new LogChanged(false);
      to = from;
    }
    return { at: 0, isInside: false };
  }

  /** The latest lines before a place. */
  async backwards(place: Place): Promise<Found> {
    const taken = new Taken(this.of.giveBack, this.of.sizes);
    const done = (to: Place): Found => ({
      entries: taken.groups.reverse().flat(),
      to,
      isMore: to.at > 0,
    });
    /** Where the line ends that is open now, with its line end. */
    let end = place;
    const line = new OpenLine(this.of.sizes.line, place.isInside);
    for (let to = place.isInside ? place.at : place.at - 1; end.at > 0; ) {
      if (!taken.hasRoomFor(line.length)) return done(end);
      if (line.isTooLong && !taken.mayLookThrough(line.length))
        return done({ at: to, isInside: true });
      const from = Math.max(0, to - this.of.sizes.part);
      const part = await this.part(from, to);
      let rest = part.length;
      for (;;) {
        const found = rest === 0 ? -1 : part.lastIndexOf(LINE_END, rest - 1);
        if (found < 0 && from > 0) break;
        const start = from + found + 1;
        line.addBefore(part.subarray(found + 1, rest));
        if (!(await taken.take(line, start))) return done(end);
        end = { at: start, isInside: false };
        line.clear();
        if (found < 0) break;
        rest = found;
      }
      line.addBefore(part.subarray(0, rest));
      to = from;
    }
    return done(end);
  }

  /** The oldest lines behind a place. */
  async forwards(place: Place): Promise<Found> {
    const taken = new Taken(this.of.giveBack, this.of.sizes);
    const done = (to: Place, isMore: boolean): Found => ({
      entries: taken.groups.flat(),
      to,
      isMore,
    });
    /** Where the line begins that is open now. */
    let start = place;
    const line = new OpenLine(this.of.sizes.line, place.isInside);
    for (let from = place.at; from < this.size; ) {
      if (!taken.hasRoomFor(line.length)) return done(start, true);
      if (line.isTooLong && !taken.mayLookThrough(line.length)) {
        // It was told of when it began.
        if (!start.isInside && !(await taken.take(line, start.at)))
          return done(start, true);
        return done({ at: from, isInside: true }, true);
      }
      const part = await this.part(
        from,
        Math.min(this.size, from + this.of.sizes.part)
      );
      let rest = 0;
      for (;;) {
        const found = part.indexOf(LINE_END, rest);
        if (found < 0) break;
        line.addBehind(part.subarray(rest, found));
        if (!start.isInside && !(await taken.take(line, start.at)))
          return done(start, true);
        rest = found + 1;
        start = { at: from + rest, isInside: false };
        line.clear();
      }
      line.addBehind(part.subarray(rest));
      from += part.length;
    }
    // The last line is still being written. One that nobody will see is gone through only once.
    return done(
      start.isInside ? { at: this.size, isInside: true } : start,
      false
    );
  }

  private async part(from: number, to: number): Promise<Buffer> {
    this.of.signal.throwIfAborted();
    // Whoever asks for nothing gets no further, and would ask for ever.
    if (to <= from) throw new LogChanged(false);
    const part = await this.of.readAt(from, to - from);
    if (part?.length !== to - from) throw new LogChanged(part === null);
    return part;
  }
}

/** A line of which not all was read yet. One that is too long is counted and not held. */
class OpenLine {
  private parts: Buffer[] = [];
  length = 0;

  constructor(
    private readonly most: number,
    private isCut: boolean
  ) {}

  get isTooLong(): boolean {
    return this.isCut || this.length > this.most;
  }

  /** Without its line end. null: it is too long. */
  get bytes(): Buffer | null {
    return this.isTooLong ? null : Buffer.concat(this.parts);
  }

  addBefore(part: Buffer): void {
    this.length += part.length;
    this.parts = this.isTooLong ? [] : [part, ...this.parts];
  }

  addBehind(part: Buffer): void {
    this.length += part.length;
    this.parts = this.isTooLong ? [] : [...this.parts, part];
  }

  clear(): void {
    this.parts = [];
    this.length = 0;
    this.isCut = false;
  }
}

/** What goes into one answer, with its limits. */
class Taken {
  readonly groups: ConversationEntry[][] = [];
  /** Bytes of lines that were not parsed. */
  private lookedThrough = 0;
  private entries = 0;
  private text = 0;
  private parsed = 0;
  private sinceGivenBack = 0;

  constructor(
    private readonly giveBack: () => Promise<void>,
    private readonly sizes: Sizes
  ) {}

  /** One line has room in every answer that has none yet, or nobody would ever get it. */
  hasRoomFor(bytes: number): boolean {
    return this.parsed === 0 || this.parsed + bytes <= this.sizes.parsed;
  }

  /** For a line that is open and too long. */
  mayLookThrough(bytes: number): boolean {
    return this.lookedThrough + bytes < this.sizes.lookedThrough;
  }

  /** false: it does not fit in any more, and belongs to the next request. */
  async take(line: OpenLine, place: number): Promise<boolean> {
    const { length, bytes } = line;
    if (bytes === null) {
      this.lookedThrough += length;
      return this.add([tooLarge(place)]);
    }
    const cost = Math.max(length, LEAST_OF_A_LINE);
    if (!this.hasRoomFor(cost)) return false;
    if (
      this.sinceGivenBack > 0 &&
      this.sinceGivenBack + cost > this.sizes.part
    ) {
      await this.giveBack();
      this.sinceGivenBack = 0;
    }
    this.parsed += cost;
    this.sinceGivenBack += cost;
    const entries = isTooDeep(bytes)
      ? [tooLarge(place)]
      : entriesIn(bytes.toString('utf-8'), place);
    // No answer could ever hold all of it.
    return this.add(isTooMuch(entries) ? [tooLarge(place)] : entries);
  }

  private add(entries: ConversationEntry[]): boolean {
    const text = sumOf(entries);
    if (
      this.entries + entries.length > LIMITS.entries ||
      this.text + text > LIMITS.answer
    )
      return false;
    this.entries += entries.length;
    this.text += text;
    if (entries.length > 0) this.groups.push(entries);
    return true;
  }
}

const tooLarge = (place: number): ConversationEntry => ({
  kind: 'note',
  id: `${place}.0`,
  at: null,
  is: 'too-large',
});

const sumOf = (entries: readonly ConversationEntry[]) =>
  entries.reduce((sum, entry) => sum + textOf(entry), 0);

const isTooMuch = (entries: readonly ConversationEntry[]) =>
  entries.length > LIMITS.entries || sumOf(entries) > LIMITS.answer;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;

/** In one pass. A bracket in a text does not count. */
function isTooDeep(line: Buffer): boolean {
  let depth = 0;
  let isText = false;
  for (let i = 0; i < line.length; i++) {
    const byte = line[i];
    if (isText) {
      if (byte === BACKSLASH) i++;
      else if (byte === QUOTE) isText = false;
    } else if (byte === QUOTE) isText = true;
    // `[` and `{`, and what closes them.
    else if (byte === 0x5b || byte === 0x7b) {
      if (++depth > DEEPEST) return true;
    } else if (byte === 0x5d || byte === 0x7d) depth--;
  }
  return false;
}
