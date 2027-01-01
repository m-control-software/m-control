import type { AgentSession } from '@m-control/contracts';
import { STATUSES } from '@m-control/tokens';

/** Which sessions wait, and which of them have a row in the lane. Pure: wait-list.ts draws them. */

/** Every session that needs the user, the oldest wait first. One that nobody knows the time of comes before all. */
export function waitsOf(all: readonly AgentSession[]): readonly AgentSession[] {
  const since = ({ statusSince }: AgentSession) =>
    statusSince === null ? -Infinity : Date.parse(statusSince);
  return all
    .filter(({ status }) => STATUSES[status].needsYou)
    .sort((a, b) => {
      const [x, y] = [since(a), since(b)];
      return x === y ? 0 : x - y;
    });
}

/** Heights, all in the same unit. */
export interface RoomForWaits {
  room: number;
  /** One row, with the space to the next one. */
  row: number;
  /** The line that counts the ones without a row. */
  more: number;
}

/**
 * How many of `count` waits get a row: the first ones, and the newest, which always has one.
 *
 * - `all`: every wait has a row.
 * - `some`: the `first` oldest ones, a line for the ones between, and the newest.
 * - `line`: there is no room for two rows, so one line says it all.
 */
export type RowsFor =
  | { is: 'all' }
  | { is: 'some'; first: number; hidden: number }
  | { is: 'line' };

export function rowsFor(
  count: number,
  { room, row, more }: RoomForWaits
): RowsFor {
  if (count * row <= room) return { is: 'all' };
  const first = Math.floor((room - more - row) / row);
  return first < 1
    ? { is: 'line' }
    : { is: 'some', first, hidden: count - first - 1 };
}
