import type { Reading } from './facts';
import {
  type KnownOpenRequest,
  type Moment,
  type Seen,
  waits,
} from './history';

// What the hooks of an agent have said about one session, and what becomes of its reading with that. It is
// laid over the facts before the table, and only adds: no event ends a wait or changes a request that the files
// show, apart from naming its kind, and none says anything about a turn. It knows no agent.

type Kind = 'permission' | 'input';

/** What an event says, by the list of its agent, such as claude-events.ts. */
export interface HookSays {
  /** No event says that a wait is over: it could be about another one of the same session. */
  readonly is: 'asks';
  readonly for: Kind;
  /**
   * true: somebody is waited for, so the session waits also when its files show nothing. false: the agent
   * asks, and nobody has to be there, as in a run without a person. That only names a wait of the files.
   */
  readonly adds: boolean;
}

interface Ask {
  readonly for: Kind;
  readonly adds: boolean;
  /** When the first event arrived that said so, and when the last one did. Never a time of the event itself. */
  readonly since: number;
  readonly at: number;
  /** The same as `at`, by the clock that nobody can set. */
  readonly elapsed: number;
  /** A read that began after it has been taken. What is new in the next one has happened after it, for sure. */
  readonly isRead: boolean;
  /** The requests that were open when it arrived. It is about them, whatever the clock of the day says. */
  readonly open: readonly string[];
}

export interface HookFacts {
  /** At most one of each kind, the last one that was heard last. */
  readonly asks: readonly Ask[];
  /** What the files said last. null: nothing yet. */
  readonly files: { readonly work: string; readonly isOpen: boolean } | null;
}

/** The time of a session file and the arrival of an event are about the same moment when they are so close. */
const SAME_MS = 2000;

/**
 * The time limit of a hook of ours. Two things have to have the same one, so there is one number: what `mctl` writes
 * into the settings of an agent, where it ends a hook that takes longer, and how long an event about a request can
 * still come after that was closed.
 */
export const HOOK_LIMIT_MS = 5000;

/** All that is news of the work of a session. Its title, for one, is none. */
const filesOf = (seen: Seen): NonNullable<HookFacts['files']> => {
  const { turn, requests, since } = seen.reading;
  return {
    work: JSON.stringify([turn, requests, since]),
    isOpen: isOpenIn(seen),
  };
};
const isOpenIn = (seen: Seen | null) => (seen?.requests ?? []).length > 0;

/** Whether the files themselves are about a later moment than this one. */
const isAfter = ({ since }: Reading, at: number) =>
  Date.parse(since ?? '') > at;

const canBeNamed = ({ kind }: KnownOpenRequest) =>
  kind === 'unknown' || kind === 'menu';
/** An event that is older than the request by more than that was about another one. */
const isAbout = ({ at, open }: Ask, { key, since }: KnownOpenRequest) =>
  open.includes(key) || at >= (since ?? at) - SAME_MS;

/** The last ask that can be about one of these requests. */
const nameFor = (asks: readonly Ask[], request: KnownOpenRequest) =>
  canBeNamed(request)
    ? asks.filter((ask) => isAbout(ask, request)).at(-1)
    : undefined;

/**
 * Whether the files showed a wait, and do not any more. A menu that the user has opened is none, unless a hook has
 * said otherwise. Where they cannot show one, they do not say that it is closed.
 */
export const hasClosed = (
  before: { readonly hooks: HookFacts | null; readonly seen: Seen | null },
  after: Seen
): boolean =>
  after.requests !== null &&
  waits(after.requests).length === 0 &&
  (waits(before.seen?.requests ?? null).length > 0 ||
    withHooks(before.hooks, before.seen)?.isInFiles === true);

/**
 * Takes one event that arrived at `at`, which can be before the last reading. `closedAt`: when a read began that
 * found a wait closed, by the clock that nobody can set. null: none has.
 */
export function hear(
  before: HookFacts | null,
  says: HookSays,
  seen: Seen | null,
  { wall: at, elapsed }: Moment,
  closedAt: number | null
): HookFacts | null {
  const isOpen = isOpenIn(seen);
  // By the clock that nobody can set: one that comes now is news, whatever time a file has.
  const isLate = seen !== null && elapsed < seen.at.elapsed;
  if (isLate && !isOpen && isAfter(seen.reading, at)) return before;

  // A notification is about a request that is there for seconds, so right after one was closed it is about that
  // one. The next request would be too young for it, and when two were open at once, the files show the other.
  const isEcho = closedAt !== null && elapsed - closedAt <= HOOK_LIMIT_MS;
  const old = before?.asks.find((ask) => ask.for === says.for);
  const ask: Ask = {
    for: says.for,
    adds: (says.adds && !isEcho) || old?.adds === true,
    since: old?.adds ? old.since : at,
    at,
    elapsed,
    isRead: isLate,
    open: isLate ? [] : (seen?.requests ?? []).map(({ key }) => key),
  };
  const others = before?.asks.filter((one) => one !== old) ?? [];
  return { asks: [...others, ask], files: seen && filesOf(seen) };
}

/** What is left of it after one more reading. */
export function afterReading(
  before: HookFacts | null,
  seen: Seen
): HookFacts | null {
  if (before === null) return null;
  const { reading } = seen;
  const open = seen.requests ?? [];
  const files = filesOf(seen);
  // What was asked was what the files showed, and that is closed. The event can have come a moment later.
  if (before.files?.isOpen && !files.isOpen) return null;
  const isOther = before.files?.work !== files.work;
  // For the first read after the event, only the times can tell: a turn can begin and ask between two reads.
  const isNewsAfter = ({ at, isRead }: Ask) =>
    isOther &&
    (isRead ||
      (reading.since === null ? before.files !== null : isAfter(reading, at)));
  const asks = before.asks
    .filter((ask) =>
      files.isOpen
        ? open.some((request) => isAbout(ask, request))
        : !isNewsAfter(ask)
    )
    .map((ask) => ({
      ...ask,
      isRead: ask.isRead || seen.at.elapsed > ask.elapsed,
    }));
  return { asks, files };
}

/** The waits of a session with what its hooks say. null: they change nothing. */
export function withHooks(
  facts: HookFacts | null,
  seen: Seen | null
): {
  readonly requests: readonly KnownOpenRequest[];
  /** false: nobody but a hook says that it waits. */
  readonly isInFiles: boolean;
  readonly since: number;
} | null {
  if (facts === null) return null;
  const open = seen?.requests ?? [];
  const isNamed = open.some((request) => nameFor(facts.asks, request));
  const requests: KnownOpenRequest[] = isNamed
    ? open.map((request) => {
        const ask = nameFor(facts.asks, request);
        return ask
          ? {
              ...request,
              kind: ask.for,
              since: Math.min(ask.since, request.since ?? ask.since),
            }
          : request;
      })
    : open.length > 0
      ? []
      : facts.asks
          .filter(({ adds }) => adds)
          .map(({ for: kind, since }) => ({ key: kind, kind, since }));
  if (requests.length === 0) return null;
  // One of them has the time of an event, so there is always one.
  const times = waits(requests).flatMap(({ since }) => since ?? []);
  return { requests, isInFiles: isNamed, since: Math.min(...times) };
}
