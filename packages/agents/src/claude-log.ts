// The end of the log of a session, <config folder>/projects/<a folder>/<session id>.jsonl, as the
// one thing that is taken from it: what the last message was, and when.
//
// A log is all that the user and the agent said to each other, and it has a credential field. So
// the fields are picked one by one, no text is kept, and no error of a parse is passed on: V8 quotes
// the text in its message. scripts/measure-sessions.mjs runs this file as it is, without a build.

/** What is no time between these years is a number of something else. */
const YEAR_2000 = Date.UTC(2000, 0);
const YEAR_2100 = Date.UTC(2100, 0);

export const isTime = (value: unknown): value is number =>
  typeof value === 'number' && value >= YEAR_2000 && value < YEAR_2100;

/** The latest message of a chat, of the user or of the agent. Nothing else leaves a log. */
export interface LastMessage {
  /**
   * - `finished`: an answer, after which its turn was over by itself.
   * - `failed`: the error that ended a turn.
   * - `called`: the agent called a tool, and nothing came back yet.
   * - `open`: anything else. How the turn ended is not known.
   */
  readonly is: 'finished' | 'failed' | 'called' | 'open';
  /** In ms since 1970. */
  readonly at: number;
}

type Raw = Record<string, unknown>;

/**
 * null: there is no message in this text. `isWhole`: it begins where the file begins. If not, its
 * first line can be the half of one, as the last one can while Claude Code writes it.
 *
 * It goes by the times: the lines of one write are not in their order.
 */
export function lastMessageIn(
  text: string,
  isWhole: boolean
): LastMessage | null {
  let last: LastMessage | null = null;
  for (const line of text.split('\n').slice(isWhole ? 0 : 1, -1)) {
    const message = messageIn(line);
    if (message && (!last || message.at >= last.at)) last = message;
  }
  return last;
}

function messageIn(line: string): LastMessage | null {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const { type, timestamp, isSidechain, isMeta, isApiErrorMessage, message } =
    raw as Raw;
  if (type !== 'user' && type !== 'assistant') return null;
  // Of a helper, or a note of Claude Code itself.
  if (isSidechain === true || isMeta === true) return null;
  const at = typeof timestamp === 'string' ? Date.parse(timestamp) : null;
  if (!isTime(at)) return null;
  if (type === 'user') return { is: 'open', at };
  if (isApiErrorMessage === true) return { is: 'failed', at };
  const reason = (message as Raw | null | undefined)?.stop_reason;
  if (reason === 'end_turn') return { is: 'finished', at };
  return { is: reason === 'tool_use' ? 'called' : 'open', at };
}

/** Whether a message is later than each of these times that is known. */
export const counts = (
  { at }: LastMessage,
  after: readonly (string | null)[]
): boolean => after.every((time) => time === null || at > Date.parse(time));
