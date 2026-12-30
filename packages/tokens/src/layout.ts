import type { LayoutId } from './sizes.js';

/**
 * Which layout a window gets, by its ratio of width to height and by its height in CSS pixels.
 * docs/design/README.md has the table, "Layout per screen".
 */
export const BORDERS = {
  /** From this ratio on: the strip. */
  strip: 3,
  /** From this ratio on: the ultrawide, or the strip in a window that is too low for a bar on top. */
  wide: 2,
  lowPx: 480,
  /** Below this ratio the lane stands above the board. */
  stacked: 1,
  /** A layout that is shown holds this far beyond a border: a share of the ratio, and pixels. */
  hold: 0.05,
  holdPx: 24,
} as const;

export interface Layout {
  id: LayoutId;
  /** The lane is above the board, in a window that is higher than wide. */
  stacked: boolean;
}

/** Whether a layout fits, with its own borders moved outwards by a share and by pixels. */
const FITS: Record<
  LayoutId,
  (ratio: number, height: number, by: number, px: number) => boolean
> = {
  strip: (ratio, height, by, px) =>
    ratio >= BORDERS.strip * (1 - by) ||
    (ratio >= BORDERS.wide * (1 - by) && height < BORDERS.lowPx + px),
  ultrawide: (ratio, height, by, px) =>
    ratio >= BORDERS.wide * (1 - by) &&
    ratio < BORDERS.strip * (1 + by) &&
    height >= BORDERS.lowPx - px,
  desktop: (ratio, _height, by) => ratio < BORDERS.wide * (1 + by),
};

/**
 * @param current the layout that is shown. Without one, as in a page that was just loaded, the plain
 * borders decide.
 */
export function layoutFor(
  width: number,
  height: number,
  current?: Layout
): Layout {
  // A window without a size has no ratio, and nobody sees it.
  if (!(width > 0 && height > 0))
    return current ?? { id: 'desktop', stacked: false };
  const ratio = width / height;
  const { hold, holdPx } = BORDERS;
  const id =
    current && FITS[current.id](ratio, height, hold, holdPx)
      ? current.id
      : (['strip', 'ultrawide', 'desktop'] as const).find((one) =>
          FITS[one](ratio, height, 0, 0)
        )!;
  const by = current?.id !== 'desktop' ? 0 : current.stacked ? hold : -hold;
  return {
    id,
    stacked: id === 'desktop' && ratio < BORDERS.stacked * (1 + by),
  };
}
