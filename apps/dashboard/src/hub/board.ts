import type {
  AgentSession,
  KnownDevice,
  SharedSettings,
  StreamMessage,
  StreamStart,
} from '@m-control/contracts';

/** What the hub has said, and up to where. */
export interface Board {
  readonly sessions: readonly AgentSession[];
  readonly devices: readonly KnownDevice[];
  /** null: the hub has said none. */
  readonly settings: SharedSettings | null;
  /** null: a stream that begins now needs a snapshot. */
  readonly cursor: string | null;
}

export const EMPTY: Board = {
  sessions: [],
  devices: [],
  settings: null,
  cursor: null,
};

type Named = { hubId: string; id: string };
const isSame = (a: Named) => (b: Named) => a.id === b.id && a.hubId === b.hubId;

/** One that is there keeps its place. */
function put<T extends Named>(list: readonly T[], one: T): readonly T[] {
  const at = list.findIndex(isSame(one));
  return at < 0 ? [...list, one] : list.with(at, one);
}

function changed(
  board: Board,
  message: Extract<StreamMessage, { type: 'changed' }>
): Board {
  const { cursor } = message;
  switch (message.topic) {
    case 'sessions':
      return {
        ...board,
        sessions: put(board.sessions, message.entity),
        cursor,
      };
    case 'devices':
      return { ...board, devices: put(board.devices, message.entity), cursor };
    case 'settings':
      return { ...board, settings: message.entity, cursor };
  }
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
      return {
        sessions: message.sessions,
        devices: message.devices,
        settings: message.settings,
        cursor,
      };
    case 'changed':
      return changed(board, message);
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
