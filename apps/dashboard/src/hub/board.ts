import type {
  AgentSession,
  KnownDevice,
  StreamMessage,
  StreamStart,
} from '@m-control/contracts';

/** What the hub has said, and up to where. */
export interface Board {
  readonly sessions: readonly AgentSession[];
  readonly devices: readonly KnownDevice[];
  /** null: a stream that begins now needs a snapshot. */
  readonly cursor: string | null;
}

export const EMPTY: Board = { sessions: [], devices: [], cursor: null };

type Named = { hubId: string; id: string };
const isSame = (a: Named) => (b: Named) => a.id === b.id && a.hubId === b.hubId;

/** One that is there keeps its place. */
function put<T extends Named>(list: readonly T[], one: T): readonly T[] {
  const at = list.findIndex(isSame(one));
  return at < 0 ? [...list, one] : list.with(at, one);
}

/**
 * The board after this message. The cursor comes with what the message changed and never before it,
 * so whoever goes on from there has missed nothing.
 */
export function apply(
  board: Board,
  message: Exclude<StreamMessage, StreamStart>
): Board {
  const { cursor } = message;
  switch (message.type) {
    case 'snapshot':
      return { sessions: message.sessions, devices: message.devices, cursor };
    case 'changed':
      return message.topic === 'sessions'
        ? { ...board, sessions: put(board.sessions, message.entity), cursor }
        : { ...board, devices: put(board.devices, message.entity), cursor };
    case 'gone': {
      const isIt = isSame(message);
      return message.topic === 'sessions'
        ? {
            ...board,
            sessions: board.sessions.filter((one) => !isIt(one)),
            cursor,
          }
        : {
            ...board,
            devices: board.devices.filter((one) => !isIt(one)),
            cursor,
          };
    }
  }
}
