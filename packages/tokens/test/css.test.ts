import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  FONTS,
  STATUSES,
  TEXT,
  THEMES,
  tokensCss,
  type FontId,
} from '@m-control/tokens';

const css = tokensCss();
const FONT_FOLDER = path.resolve(__dirname, '../fonts');
const fontIds = Object.keys(FONTS) as FontId[];

/** The declarations of the first rule with this selector. */
function rule(selector: string): string {
  const at = css.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
}

describe('the CSS', () => {
  it('uses only variables that it also sets', () => {
    const set = new Set([...css.matchAll(/(--[\w-]+):/g)].map(([, n]) => n));
    set.add('--u');
    const used = [...css.matchAll(/var\((--[\w-]+)/g)].map(([, n]) => n);
    expect(used.length).toBeGreaterThan(100);
    expect(used.filter((n) => !set.has(n))).toEqual([]);
  });

  it('has every colour of every theme, for light and dark', () => {
    for (const [id, theme] of Object.entries(THEMES)) {
      const block = rule(`[data-theme='${id}']`);
      for (const role of Object.keys(theme.dark)) {
        expect(block).toContain(`--c-${role}: `);
      }
      expect(block).toContain(
        `--c-tile: light-dark(${theme.light.tile}, ${theme.dark.tile});`
      );
    }
  });

  it('has a motion for each status that moves', () => {
    for (const { motion } of Object.values(STATUSES)) {
      if (motion) expect(css).toContain(`@keyframes mc-${motion} {`);
    }
  });

  it('never makes text smaller than the smallest size', () => {
    const block = rule('[data-layout]');
    for (const [name, { fit }] of Object.entries(TEXT)) {
      if (fit > 0) expect(block).toContain(`--fs-${name}: max(var(--fs-min),`);
    }
  });

  it('gives a touch target 44 px where there is a touch screen', () => {
    expect(css).toMatch(
      /@media \(any-pointer: coarse\) \{\s+\[data-layout='desktop'\], \[data-layout='ultrawide'\] \{\s+--touch: max\(44px,/
    );
  });
});

describe('the fonts', () => {
  it('are all there, and nothing else is', () => {
    const used = fontIds.flatMap((id) => FONTS[id].files.map((f) => f.file));
    expect(fs.readdirSync(FONT_FOLDER).sort()).toEqual(
      [...used, 'OFL.txt'].sort()
    );
    for (const file of used) expect(css).toContain(`/fonts/${file}'`);
  });

  // The licence asks for its text and the copyright next to every copy.
  it('that ship have their licence next to them, and in the CSS', () => {
    const licence = fs.readFileSync(path.join(FONT_FOLDER, 'OFL.txt'), 'utf-8');
    expect(licence).toContain('SIL OPEN FONT LICENSE Version 1.1');
    for (const { files, copyright, name } of Object.values(FONTS)) {
      if (files.length === 0) continue;
      expect(copyright, name).toBeTruthy();
      expect(licence).toContain(copyright);
      expect(css).toContain(copyright);
    }
    // A reserved name must not be used for a file that was changed.
    expect(licence).not.toMatch(/^Copyright.*Reserved Font Name/im);
    expect(css).toMatch(/^\/\*! /);
  });
});
