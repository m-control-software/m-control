import * as fs from 'fs';
import * as path from 'path';
import { THEMES } from '@m-control/tokens';
import { describe, expect, it } from 'vitest';

/** What the window that covers one screen (apps/kiosk) shows while there is no dashboard. */
describe('the own page of the window', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../apps/kiosk/src/Rules.cs'),
    'utf8'
  );
  const colour = (name: string) =>
    new RegExp(`\\b${name} = "(#[0-9a-f]{6})"`).exec(source)?.[1];

  // C# cannot import the tokens, so the three colours are copies.
  it('has the colours of the theme that a page starts with', () => {
    const { grout, ink, mute } = THEMES.panel.dark;
    expect([colour('Ground'), colour('Ink'), colour('Mute')]).toEqual([
      grout,
      ink,
      mute,
    ]);
  });
});
