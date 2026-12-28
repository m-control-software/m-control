import { describe, expect, it } from 'vitest';
import {
  contrast,
  GRAPHIC_PAIRS,
  measure,
  NOT_NEEDED,
  SURFACES,
  TEXT_PAIRS,
  THEMES,
  type Mode,
  type ThemeId,
} from '@m-control/tokens';

const palettes = (Object.keys(THEMES) as ThemeId[]).flatMap((theme) =>
  (['dark', 'light'] as Mode[]).map((mode) => ({ theme, mode }))
);

describe('contrast', () => {
  it('is the ratio of WCAG', () => {
    expect(contrast('#000000', '#ffffff')).toBe(21);
    expect(contrast('#ffffff', '#777777')).toBeCloseTo(4.48, 2);
    expect(contrast('#ff6900', '#ff6900')).toBe(1);
  });

  it.each(palettes)('is enough in $theme, $mode', ({ theme, mode }) => {
    const rows = measure(theme, mode);
    // One row per pair, and one more for text under the mouse.
    expect(rows.length).toBeGreaterThan(
      TEXT_PAIRS.length + GRAPHIC_PAIRS.length
    );
    const low = rows
      .filter((r) => r.ratio < r.limit)
      .map((r) => `${r.pair}: ${r.ratio.toFixed(2)}, needs ${r.limit}`);
    expect(low).toEqual([]);
  });
});

describe('the list of pairs', () => {
  const name = (p: { front: string; back: string }) =>
    `${p.front} on ${p.back}`;

  it('has every pair once, and says why', () => {
    const all = [...TEXT_PAIRS, ...GRAPHIC_PAIRS, ...NOT_NEEDED];
    expect(new Set(all.map(name)).size).toBe(all.length);
    expect(all.filter((p) => p.why.length < 10)).toEqual([]);
  });

  // An excuse for a pair that passes everywhere hides the day when it stops.
  it('excuses only pairs that are below 3 somewhere', () => {
    const needless = NOT_NEEDED.filter(({ front, back }) =>
      palettes.every(({ theme, mode }) => {
        const [a, b] = [THEMES[theme][mode][front], THEMES[theme][mode][back]];
        return (
          a !== 'transparent' && b !== 'transparent' && contrast(a, b) >= 3
        );
      })
    );
    expect(needless.map(name)).toEqual([]);
  });

  it('has the text of every lit area', () => {
    const listed = TEXT_PAIRS.map(name);
    for (const [surface, roles] of Object.entries(SURFACES)) {
      expect(listed).toContain(`${roles.ink} on ${surface}`);
      expect(listed).toContain(`${roles.mute} on ${surface}`);
      expect(listed).toContain(`${roles['on-plate']} on ${roles.plate}`);
    }
  });
});
