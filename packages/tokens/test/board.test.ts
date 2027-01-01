import { describe, expect, it } from 'vitest';
import {
  BOARD_GAP,
  SPOTS,
  TILE_MIN,
  WAIT_LIMITS,
  boardPlan,
  tokensCss,
  type LayoutId,
} from '@m-control/tokens';

/** How many columns the board has, and which kind of tile. docs/design/README.md, "Layout per screen". */

/** The room of the board in a window, in units: without the lane, the bar and the gaps around them. */
function roomIn(width: number, height: number): [LayoutId, number, number] {
  const ratio = width / height;
  const layout: LayoutId =
    ratio >= 3 || (ratio >= 2 && height < 480)
      ? 'strip'
      : ratio >= 2
        ? 'ultrawide'
        : 'desktop';
  const share = {
    strip: height / 100,
    desktop: width / 470,
    ultrawide: width / 780,
  };
  const unit = Math.max(4, share[layout]);
  const [w, h] = [width / unit, height / unit];
  return [
    layout,
    w - Math.min(80, w * 0.4) - 3,
    h - (layout === 'strip' ? 2 : 16),
  ];
}
const planIn = (
  width: number,
  height: number,
  count: number,
  isMany?: boolean
) => {
  const [layout, w, h] = roomIn(width, height);
  return boardPlan(layout, count, w, h, isMany);
};

describe('the kind of tile and the columns', () => {
  it.each([
    ['the Xeneon', 2560, 720, 'large', 4, 5],
    ['the Xeneon at 150 %', 1707, 480, 'large', 4, 5],
    ['a desktop', 1920, 1080, 'large', 4, 5],
    ['an ultrawide', 3440, 1440, 'large', 8, 10],
    ['a browser on a full HD screen', 1920, 900, 'large', 6, 10],
    ['a smaller one', 1720, 800, 'large', 5, 8],
    ['a window of 1100 × 800', 1100, 800, 'large', 3, 4],
    ['a low window', 844, 300, 'compact', 3, 3],
    ['the smallest window', 640, 240, 'compact', 2, 2],
  ])(
    '%s, %i × %i: up to 8 sessions are %s, in %i columns, and 20 in %i',
    (_name, width, height, density, few, many) => {
      expect(planIn(width, height, 8)).toMatchObject({ density, columns: few });
      expect(planIn(width, height, 20)).toMatchObject({
        density: 'compact',
        columns: many,
      });
    }
  );

  it('has large tiles on the Xeneon, whatever is found to be too narrow', () => {
    // A tile there is 67.4 wide. A text without room gets shorter, never the tile.
    expect(TILE_MIN.large.width).toBeLessThanOrEqual(67);
  });

  it.each([
    [0, 'large'],
    [1, 'large'],
    [8, 'large'],
    [9, 'compact'],
    [20, 'compact'],
    [21, 'compact'],
  ])('shows %i sessions on the Xeneon in %s tiles', (count, density) => {
    expect(planIn(2560, 720, count).density).toBe(density);
  });

  it('changes at the smallest size of a tile, and not before', () => {
    const { width, height } = TILE_MIN.large;
    const wide = (tiles: number, one: number) =>
      tiles * one + (tiles - 1) * BOARD_GAP;
    const at = (w: number, h: number) => boardPlan('strip', 8, w, h);
    expect(at(wide(4, width), wide(2, height))).toMatchObject({
      density: 'large',
      columns: 4,
    });
    expect(at(wide(4, width) - 0.1, wide(3, height))).toMatchObject({
      density: 'large',
      columns: 3,
    });
    expect(at(wide(4, width), wide(2, height) - 0.1).density).toBe('compact');
    expect(at(wide(2, width) - 0.1, 1000).density).toBe('compact');

    const small = TILE_MIN.compact.width;
    const columns = (w: number) => boardPlan('strip', 20, w, 98).columns;
    expect(columns(wide(5, small))).toBe(5);
    expect(columns(wide(5, small) - 0.1)).toBe(4);
    expect(columns(small / 2)).toBe(1);
  });
});

describe('the spots', () => {
  it('are there without a session too, so a tile keeps its size when others come and go', () => {
    const sizeOf = (count: number) => {
      const { columns, rowHeight, spots } = planIn(2560, 720, count);
      return { columns, rowHeight, spots };
    };
    for (const count of [0, 1, 5]) expect(sizeOf(count)).toEqual(sizeOf(8));
    for (const count of [9, 13]) expect(sizeOf(count)).toEqual(sizeOf(20));
    expect(sizeOf(1).spots).toBe(SPOTS.few);
    expect(sizeOf(9).spots).toBe(SPOTS.many);
  });

  it('go to the end of the last row', () => {
    // Three columns, so eight sessions leave one.
    expect(planIn(844, 300, 8)).toMatchObject({ columns: 3, spots: 9 });
  });

  it('are only as many as there is room for, unless a session needs one', () => {
    // Two columns of compact tiles, and two rows on the screen.
    expect(planIn(640, 240, 1)).toMatchObject({ spots: 4, scrolls: false });
    expect(planIn(640, 240, 4)).toMatchObject({ spots: 4, scrolls: false });
    expect(planIn(640, 240, 5)).toMatchObject({ spots: 6, scrolls: true });
  });

  it('share the height of a strip, and have the rows of the mockup elsewhere', () => {
    expect(planIn(2560, 720, 8).rowHeight).toBeCloseTo(48.5);
    expect(planIn(2560, 720, 20).rowHeight).toBeCloseTo(23.75);
    for (const [width, height] of [
      [1920, 1080],
      [3440, 1440],
    ]) {
      expect(planIn(width, height, 8).rowHeight).toBe(46);
      expect(planIn(width, height, 20).rowHeight).toBe(26);
    }
  });
});

describe('a board without room', () => {
  it('scrolls, and its rows are never lower than a tile needs', () => {
    expect(planIn(844, 300, 8).scrolls).toBe(false);
    for (const [width, height] of [
      [844, 300],
      [640, 240],
    ])
      expect(planIn(width, height, 20)).toMatchObject({
        scrolls: true,
        rowHeight: TILE_MIN.compact.height,
      });
    for (const [width, height] of [
      [2560, 720],
      [1920, 1080],
      [3440, 1440],
    ])
      expect(planIn(width, height, 20).scrolls).toBe(false);
  });

  it('keeps its kind of tile for a session more, and scrolls until that may change', () => {
    const before = planIn(2560, 720, 8);
    expect(planIn(2560, 720, 9, false)).toEqual({
      ...before,
      spots: 12,
      scrolls: true,
    });
    expect(planIn(2560, 720, 8, true)).toEqual(planIn(2560, 720, 9));
  });

  it('is as in a large window while it has no size', () => {
    expect(boardPlan('strip', 8, 0, 0)).toMatchObject({
      columns: 4,
      density: 'large',
      scrolls: false,
    });
    expect(boardPlan('desktop', 9, 0, 0)).toMatchObject({
      columns: 5,
      density: 'compact',
    });
  });
});

it('the mark on a wait bar is where the alert limit is', () => {
  const { alertMin, takeoverMin } = WAIT_LIMITS;
  expect([alertMin, takeoverMin]).toEqual([10, 30]);
  const [, at] = /--wait-mark-at: ([\d.]+)%/.exec(tokensCss()) ?? [];
  expect(Number(at)).toBeCloseTo((alertMin / takeoverMin) * 100);
});
