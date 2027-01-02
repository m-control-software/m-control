import type {
  ConversationCall,
  ConversationEntry,
  ConversationSaid,
  SessionStatus,
} from '@m-control/contracts';
import { STATUSES } from '@m-control/tokens';
import { NOTES, type Outcome, promptWords, stepWords } from './words';

/** What the view of a session shows, made of the entries of its conversation. Pure: session.ts draws it. */

interface Dated {
  id: string;
  at: string | null;
}
export type Item =
  /** One sentence: a prompt in short, one or several calls, or a note. */
  | (Dated & { is: 'step'; by: 'user' | 'agent'; says: string })
  | (Dated & { is: 'said'; said: ConversationSaid });

/** What stands below the steps and the last answer. */
export interface Tail {
  /** Only then it is lit. Nothing waits that the status does not say. */
  waits: 'permission' | 'answer' | null;
  /** The calls without a result, as they stand in the log. Nobody knows which one waits. */
  open: readonly ConversationCall[];
  /** A question that has no answer in the log. */
  asks: readonly ConversationCall[];
}

export interface Story {
  /** The last turn in short. */
  steps: readonly Item[];
  /** Every text of the agent since its last call that has a result. */
  answer: readonly ConversationSaid[];
  /** Everything that was said, with the same steps in between. */
  all: readonly Item[];
  tail: Tail | null;
  /** What the agent edited in this turn, each file once. */
  files: readonly string[];
  /** The last prompt is not in the entries: the turn has begun before them. */
  isStartMissing: boolean;
}

/** In these, a call without a result does not get one any more. */
const OVER: readonly SessionStatus[] = ['idle', 'done', 'failed', 'ended'];

/** @param status the one that is known now: `stale` while the hub does not answer */
export function storyOf(
  entries: readonly ConversationEntry[],
  status: SessionStatus
): Story {
  const outcomes = new Map(
    entries.flatMap((one) =>
      one.kind === 'result' ? [[one.of, one.outcome ?? 'not-known']] : []
    ) as [string, Outcome][]
  );
  const start = entries.findLastIndex(isPrompt);
  const isOver = OVER.includes(status);
  const outcomeOf = ({ id }: ConversationCall, at: number): Outcome =>
    outcomes.get(id) ?? (isOver || at < start ? 'never' : 'open');

  const turn = entries.slice(Math.max(0, start));
  const calls = turn.filter((one) => one.kind === 'call');
  const open = calls.filter(({ id }) => !outcomes.has(id));
  const needsYou = STATUSES[status].needsYou;
  const isPermission = status === 'awaiting-permission';
  // A question is shown in full also when nothing says that it waits.
  const asks = isPermission || isOver ? [] : open.filter(isAsk);
  const tail: Tail | null =
    needsYou || asks.length > 0
      ? {
          waits: isPermission ? 'permission' : needsYou ? 'answer' : null,
          open: isPermission ? open : [],
          asks,
        }
      : null;
  const below = new Set([...(tail?.open ?? []), ...asks].map(({ id }) => id));

  const lastDone = turn.findLastIndex(
    (one) => one.kind === 'call' && outcomes.has(one.id)
  );
  const files = calls.flatMap((call) =>
    call.does === 'edit' && call.about && outcomes.get(call.id) === 'ok'
      ? [call.about]
      : []
  );
  return {
    steps: itemsOf(entries, Math.max(0, start), outcomeOf, below, true),
    answer: turn.slice(lastDone + 1).filter(isAnswer),
    all: itemsOf(entries, 0, outcomeOf, below, false),
    tail,
    files: [...new Set(files)],
    isStartMissing: start < 0 && entries.length > 0,
  };
}

const isPrompt = (one: ConversationEntry) =>
  one.kind === 'said' && one.by === 'user';
const isAnswer = (one: ConversationEntry): one is ConversationSaid =>
  one.kind === 'said' && one.by === 'agent';
const isAsk = ({ does, questions }: ConversationCall) =>
  does === 'ask' && questions.length > 0;

/** Calls of one kind that went well and follow each other are one step. */
function itemsOf(
  entries: readonly ConversationEntry[],
  from: number,
  outcomeOf: (call: ConversationCall, at: number) => Outcome,
  below: ReadonlySet<string>,
  isShort: boolean
): Item[] {
  const items: Item[] = [];
  let group: ConversationCall[] = [];
  const end = () => {
    if (group.length > 0) items.push(stepOf(group, 'ok'));
    group = [];
  };
  for (let at = from; at < entries.length; at++) {
    const one = entries[at];
    switch (one.kind) {
      // It comes whenever it comes, between other calls too.
      case 'result':
        break;
      case 'note':
        end();
        items.push({
          is: 'step',
          by: one.is === 'interrupted' ? 'user' : 'agent',
          id: one.id,
          at: one.at,
          says: NOTES[one.is],
        });
        break;
      case 'said':
        // What the agent says between two calls is no step, and ends none.
        if (isShort && one.by === 'agent') break;
        end();
        items.push(
          isShort
            ? {
                is: 'step',
                by: 'user',
                id: one.id,
                at: one.at,
                says: promptWords(one.text),
              }
            : { is: 'said', id: one.id, at: one.at, said: one }
        );
        break;
      case 'call': {
        if (below.has(one.id)) break;
        const outcome = outcomeOf(one, at);
        if (outcome !== 'ok') {
          end();
          items.push(stepOf([one], outcome));
          break;
        }
        if (group.length > 0 && !isSameKind(group[0], one)) end();
        group.push(one);
      }
    }
  }
  end();
  return items;
}

const isSameKind = (a: ConversationCall, b: ConversationCall) =>
  a.does === b.does &&
  (a.does !== 'other' || a.tool === b.tool) &&
  // Each question and each plan that the user has seen is a step of its own.
  a.does !== 'ask' &&
  (a.whole === null || a.does !== 'plan') &&
  (b.whole === null || b.does !== 'plan');

const stepOf = (
  calls: readonly ConversationCall[],
  outcome: Outcome
): Item => ({
  is: 'step',
  by: 'agent',
  id: calls[0].id,
  at: calls[0].at,
  says: stepWords(calls, outcome),
});
