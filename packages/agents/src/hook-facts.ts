import type { Reading } from './facts';
import {
  type KnownOpenRequest,
  type Moment,
  type Seen,
  waits,
} from './history';

// What the hooks of an agent have said about one session, and what becomes of its reading with that. It is
// laid over the facts before the table, and only adds: no event closes or changes a request that the files
// show, apart from naming its kind, and none says anything about a turn. It knows no agent.

type Kind = 'permission' | 'input';

/** What an event says, by the list of its agent, such as claude-events.ts. */
export type HookSays =
  | {
      readonly is: 'asks';
      readonly for: Kind;
      /**
       * true: somebody is waited for, so the session waits also when its files show nothing. false: the agent
       * asks, and nobody has to be there, as in a run without a person. That only names a wait of the files.
       */
      readonly adds: boolean;
    }
  | { readonly is: 'moved-on' };

interface Ask {
  readonly for: Kind;
  readonly adds: boolean;
  /** When the first event arrived that said so, and when the last one did. Never a time of the event itself. */
  readonly since: number;
  readonly at: number;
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
  since !== null && Date.parse(since) > at;

const canBeNamed = ({ kind }: KnownOpenRequest) =>
  kind === 'unknown' || kind === 'menu';
/** An event that is older than the request by more than that was about another one. */
const isAbout = ({ at, open }: Ask, { key, since }: KnownOpenRequest) =>
  open.includes(key) || since === null || at >= since - SAME_MS;

/** The last ask that can be about one of these requests. */
const nameFor = (asks: readonly Ask[], request: KnownOpenRequest) =>
  canBeNamed(request)
    ? asks.filter((ask) => isAbout(ask, request)).at(-1)
    : undefined;

/** Takes one event that arrived at `at`, which can be before the last reading. */
export function hear(
  before: HookFacts | null,
  says: HookSays,
  seen: Seen | null,
  { wall: at, elapsed }: Moment
): HookFacts | null {
  const isOpen = isOpenIn(seen);
  // It ends only what the files do not show.
  if (says.is === 'moved-on') return isOpen ? before : null;
  // By the clock that nobody can set: one that comes now is news, whatever time a file has.
  const isLate = seen !== null && elapsed < seen.at.elapsed;
  if (isLate && !isOpen && isAfter(seen.reading, at)) return before;

  const old = before?.asks.find((ask) => ask.for === says.for);
  const ask: Ask = {
    for: says.for,
    adds: says.adds || old?.adds === true,
    since: old?.adds ? old.since : at,
    at,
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
  const { reading, requests } = seen;
  const files = filesOf(seen);
  // What was asked was what the files showed, and that is closed. The event can have come a moment later.
  if (before.files?.isOpen && !files.isOpen) return null;
  const isOther = before.files?.work !== files.work;
  // That it was read after the event is not enough: a turn can begin and ask between two reads.
  const isNewsAfter = ({ at }: Ask) =>
    isOther &&
    (reading.since === null ? before.files !== null : isAfter(reading, at));
  // After news, what is left is the name of a request that the files show.
  const asks = before.asks.filter(
    (ask) =>
      !isNewsAfter(ask) ||
      requests?.some((request) => canBeNamed(request) && isAbout(ask, request))
  );
  return asks.length > 0 ? { asks, files } : null;
}

/** The waits of a session with what its hooks say. null: they change nothing. */
export function withHooks(
  facts: HookFacts | null,
  seen: Seen | null
): {
  readonly requests: readonly KnownOpenRequest[];
  /** false: nobody but a hook says that it waits. */
  readonly isInFiles: boolean;
  readonly since: number | null;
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
  const times = waits(requests).flatMap(({ since }) => since ?? []);
  return {
    requests,
    isInFiles: isNamed,
    since: times.length > 0 ? Math.min(...times) : null,
  };
}
