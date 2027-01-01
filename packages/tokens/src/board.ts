import { SPACE, type DensityId, type LayoutId } from './sizes.js';

/** How many sessions the board has a spot for: as large tiles, and as compact ones. */
export const SPOTS = { few: 8, many: 20 } as const;

/** Between two spots. */
export const BOARD_GAP = SPACE[1];

/**
 * The smallest tile of each kind in which nothing is cut, in any font. `pnpm look` has stages of this
 * size. A large tile on the Xeneon is 67.4 wide: a text that has no room there gets a shorter form, and
 * this number never gets larger than that for it.
 */
export const TILE_MIN = {
  large: { width: 63, height: 44 },
  compact: { width: 38, height: 23 },
} as const;

/** The board of each layout, as it was approved. `null`: the rows share the height. */
const GRID: Record<
  LayoutId,
  Record<keyof typeof SPOTS, { columns: number; row: number | null }>
> = {
  strip: { few: { columns: 4, row: null }, many: { columns: 5, row: null } },
  desktop: { few: { columns: 4, row: 46 }, many: { columns: 5, row: 26 } },
  ultrawide: { few: { columns: 8, row: 46 }, many: { columns: 10, row: 26 } },
};

/**
 * The minutes at which a wait raises an alert, and at which it takes over the strip, as the design has them. Somebody
 * can change them in the settings; a hub begins with the same two, and a test of the page holds them equal.
 */
export const WAIT_LIMITS = { alertMin: 10, takeoverMin: 30 } as const;

export interface BoardPlan {
  columns: number;
  density: Exclude<DensityId, 'mini'>;
  /** In units. */
  rowHeight: number;
  /** How many spots are drawn, with those that no session has: up to the end of the last row. */
  spots: number;
  scrolls: boolean;
}

/**
 * The board for this many sessions and this much room, in units. A window that gets smaller has fewer
 * columns first, then compact tiles, and then a board that scrolls.
 *
 * @param isMany whether the board is one for more than 8 sessions. Without it, their number says so. A
 * board that somebody touches keeps what it was, and scrolls when it has no room for one more.
 */
export function boardPlan(
  layout: LayoutId,
  count: number,
  width: number,
  height: number,
  isMany = count > SPOTS.few
): BoardPlan {
  const spots = isMany ? SPOTS.many : SPOTS.few;
  const { columns: most, row } = GRID[layout][isMany ? 'many' : 'few'];
  // Nobody sees a board without a size.
  if (!(width > 0 && height > 0))
    return {
      columns: most,
      density: isMany ? 'compact' : 'large',
      rowHeight: row ?? TILE_MIN.large.height,
      spots,
      scrolls: false,
    };

  const columnsOf = (tile: number, least: number) => {
    let columns = most;
    while (columns > least && share(width, columns) < tile) columns--;
    return columns;
  };
  const planOf = (density: BoardPlan['density'], columns: number) => {
    const least = TILE_MIN[density].height;
    const rowsFor = (n: number) => Math.ceil(n / columns);
    const fixed = density === 'large' || isMany ? row : GRID[layout].many.row;
    // As many rows of spots as there is room for, and as many as the sessions need.
    const fitting = Math.floor(
      (height + BOARD_GAP) / ((fixed ?? least) + BOARD_GAP)
    );
    const rows = Math.max(
      1,
      rowsFor(Math.min(count, spots)),
      Math.min(rowsFor(spots), fitting)
    );
    const rowHeight = fixed ?? Math.max(least, share(height, rows));
    const needed = Math.max(rows, rowsFor(count));
    return {
      columns,
      density,
      rowHeight,
      spots: needed * columns,
      scrolls: needed * (rowHeight + BOARD_GAP) - BOARD_GAP > height + 0.01,
    };
  };

  if (!isMany) {
    const { width: wide, height: high } = TILE_MIN.large;
    const columns = columnsOf(wide, 2);
    const rows = Math.ceil(spots / columns);
    if (
      share(width, columns) >= wide &&
      share(height, rows) >= (row ?? high) - 0.01
    )
      return planOf('large', columns);
  }
  return planOf('compact', columnsOf(TILE_MIN.compact.width, 1));
}

/** What each of `parts` has of a length with gaps between them. */
const share = (length: number, parts: number) =>
  (length - BOARD_GAP * (parts - 1)) / parts;
