/** The board as data: what is in each spot. Knows nothing of a browser. */
export type Spots = readonly (string | null)[];
export type DropMode = 'swap' | 'insert';

/** Lets a tile rest before it is a drag. Both stacks use the same numbers. */
export const HOLD_MS = 350;
export const HOLD_TOLERANCE_PX = 10;
export const MOUSE_DISTANCE_PX = 5;

/** The spots after a drop. */
export function place(
  spots: Spots,
  from: number,
  to: number,
  mode: DropMode
): Spots {
  if (from === to) return spots;
  const next = [...spots];
  if (mode === 'swap') {
    [next[from], next[to]] = [next[to], next[from]];
  } else {
    next.splice(to, 0, ...next.splice(from, 1));
  }
  return next;
}

/** Where the tile in `spot` is drawn while another one hovers over `to`. */
export function shownAt(
  spot: number,
  from: number,
  to: number,
  mode: DropMode
): number {
  if (mode === 'swap' || spot === from) return spot;
  if (from < spot && spot <= to) return spot - 1;
  if (to <= spot && spot < from) return spot + 1;
  return spot;
}

/**
 * Every session keeps its spot. One that is gone leaves it empty, a new one takes
 * the first empty one.
 */
export function settle(spots: Spots, ids: readonly string[]): Spots {
  const next = spots.map((id) => (id !== null && ids.includes(id) ? id : null));
  for (const id of ids) {
    if (next.includes(id)) continue;
    const free = next.indexOf(null);
    if (free >= 0) next[free] = id;
  }
  return next.every((id, i) => id === spots[i]) ? spots : next;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/** The next spot in a direction, or the same one at the edge. */
export function step(
  spot: number,
  direction: Direction,
  size: number,
  columns: number
): number {
  const column = spot % columns;
  switch (direction) {
    case 'left':
      return column > 0 ? spot - 1 : spot;
    case 'right':
      return column < columns - 1 && spot + 1 < size ? spot + 1 : spot;
    case 'up':
      return spot >= columns ? spot - columns : spot;
    case 'down':
      return spot + columns < size ? spot + columns : spot;
  }
}

/** `grid-area` of a spot. With the end lines, or it runs to the edge of the board. */
export function cellArea(spot: number, columns: number): string {
  const [row, column] = [Math.floor(spot / columns) + 1, (spot % columns) + 1];
  return `${row} / ${column} / ${row + 1} / ${column + 1}`;
}

/** What the live region says. */
export const say = {
  lifted: (title: string, spot: number): string =>
    `${title} lifted from spot ${spot + 1}. Arrows move it, Space drops it, Escape puts it back.`,
  over: (title: string, spot: number): string =>
    `${title} over spot ${spot + 1}.`,
  dropped: (title: string, spot: number): string =>
    `${title} dropped on spot ${spot + 1}.`,
  cancelled: (title: string, spot: number): string =>
    `${title} is back on spot ${spot + 1}.`,
};
