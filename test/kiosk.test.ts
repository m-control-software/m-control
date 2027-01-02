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

/**
 * The program reads what `mctl hub status` says to people: a rollback can give it an older `mctl`, which has no other answer. So
 * nobody may change these words in one place only.
 */
describe('what the program knows of `mctl hub status`', () => {
  const read = (file: string) =>
    fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
  const rules = read('apps/kiosk/src/Rules.cs');
  const hub = read('apps/mctl/src/commands/hub.ts').replaceAll(
    '${hubName()}',
    'hub'
  );

  const word = (name: string) =>
    new RegExp(`\\b${name} = "([^"]+)"`).exec(rules)?.[1];

  it.each(['NoneRuns', 'Unclean', 'WasTold', 'ProcessIs'])('%s', (name) => {
    expect(word(name)).toBeDefined();
    expect(hub).toContain(word(name));
  });

  // Without it, a hub that crashes before the program has seen it is not started again once the user has stopped one.
  it('when the hub that has crashed was started', () => {
    expect(hub).toContain(
      `${word('StartedAt')} \${last.since} and ${word('Unclean')}`
    );
  });
});
