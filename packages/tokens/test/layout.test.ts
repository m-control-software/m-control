import { describe, expect, it } from 'vitest';
import { layoutFor, UNIT, UNIT_MIN_PX, type Layout } from '@m-control/tokens';

/** Which layout a window gets. The table is in docs/design/README.md, "Layout per screen". */

const strip: Layout = { id: 'strip', stacked: false };
const desktop: Layout = { id: 'desktop', stacked: false };
const stacked: Layout = { id: 'desktop', stacked: true };
const ultrawide: Layout = { id: 'ultrawide', stacked: false };

describe('a window that was just opened', () => {
  it.each<[string, number, number, Layout]>([
    ['the Xeneon', 2560, 720, strip],
    ['the Xeneon at 125 %', 2048, 576, strip],
    ['the Xeneon at 150 %', 1707, 480, strip],
    ['a desktop', 1920, 1080, desktop],
    ['an ultrawide', 3440, 1440, ultrawide],
    ['an older ultrawide', 2560, 1080, ultrawide],
    ['a low window', 844, 300, strip],
    ['a laptop at 125 %', 1536, 864, desktop],
    ['half of an ultrawide', 1720, 1400, desktop],
    ['half of a desktop', 960, 1040, stacked],
    ['a phone', 390, 844, stacked],
    ['the smallest', 640, 240, strip],
    ['exactly three to one', 1500, 500, strip],
    ['a little less', 1499, 500, ultrawide],
    ['exactly two to one', 1200, 600, ultrawide],
    ['a little less', 1199, 600, desktop],
    ['two to one and low', 958, 479, strip],
    ['two to one and just high enough', 960, 480, ultrawide],
    ['as high as wide', 800, 800, desktop],
    ['a little higher', 799, 800, stacked],
  ])('%s, %i × %i', (_name, width, height, layout) => {
    expect(layoutFor(width, height)).toEqual(layout);
  });
});

describe('a window that is dragged', () => {
  // Beyond the border by 5 % of the ratio, or by 24 px of the height, and not before.
  it.each<[string, Layout, number, number, Layout]>([
    ['the strip holds at 2.86', strip, 2860, 1000, strip],
    ['and not at 2.84', strip, 2840, 1000, ultrawide],
    ['the ultrawide holds at 3.14', ultrawide, 3140, 1000, ultrawide],
    ['and not at 3.16', ultrawide, 3160, 1000, strip],
    ['the ultrawide holds at 1.91', ultrawide, 1910, 1000, ultrawide],
    ['and not at 1.89', ultrawide, 1890, 1000, desktop],
    ['the desktop holds at 2.09', desktop, 2090, 1000, desktop],
    ['and not at 2.11', desktop, 2110, 1000, ultrawide],
    ['a low strip holds at 503 px', strip, 1257, 503, strip],
    ['and not at 505 px', strip, 1262, 505, ultrawide],
    ['the ultrawide holds at 457 px', ultrawide, 1142, 457, ultrawide],
    ['and not at 455 px', ultrawide, 1137, 455, strip],
    ['a low strip holds at 1.91', strip, 573, 300, strip],
    ['and not at 1.89', strip, 567, 300, desktop],
    ['a low desktop holds at 2.09', desktop, 627, 300, desktop],
    ['and is a strip at 2.11', desktop, 633, 300, strip],
    ['side by side holds at 0.96', desktop, 960, 1000, desktop],
    ['and not at 0.94', desktop, 940, 1000, stacked],
    ['one above the other holds at 1.04', stacked, 1040, 1000, stacked],
    ['and not at 1.06', stacked, 1060, 1000, desktop],
    ['a leap ends where a new window would', strip, 960, 1040, stacked],
    ['also inside of a band', strip, 970, 1000, stacked],
    ['another leap', stacked, 2560, 720, strip],
  ])('%s', (_name, current, width, height, layout) => {
    expect(layoutFor(width, height, current)).toEqual(layout);
  });

  it('changes once on the way over a border, whichever way it moves', () => {
    for (const [from, to] of [
      [1000, 4000],
      [4000, 1000],
    ]) {
      let current = layoutFor(from, 1000);
      const seen = [current.id];
      for (let w = from; w !== to; w += Math.sign(to - from)) {
        // Back and forth by 10 px at every step, as a hand does.
        for (const width of [w, w + 10, w - 10, w]) {
          current = layoutFor(width, 1000, current);
          if (current.id !== seen.at(-1)) seen.push(current.id);
        }
      }
      expect(seen).toHaveLength(3);
    }
  });

  it('keeps its layout while the window has no size', () => {
    expect(layoutFor(0, 0, ultrawide)).toEqual(ultrawide);
    expect(layoutFor(160, 0, desktop)).toEqual(desktop);
    expect(layoutFor(0, 0)).toEqual(desktop);
  });
});

it('no unit is smaller than the smallest one, in any layout', () => {
  expect(UNIT_MIN_PX * 3.5).toBe(14);
  for (const unit of Object.values(UNIT))
    expect(unit).toMatch(new RegExp(`^max\\(${UNIT_MIN_PX}px, .+\\)$`));
});
