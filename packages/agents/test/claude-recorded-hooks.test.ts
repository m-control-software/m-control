import { describe, expect, it } from 'vitest';
import type { ObservedSession } from '../src/facts';
import { saysOf } from '../src/hook-lists';
import { Played, Recording } from './recording';

/**
 * What the hooks of the real Claude Code said, next to its files, on Linux: the same looks with the events and
 * without them. What each situation is: scripts/record-claude-sessions.mjs, `--part=hooks`.
 */

const recording = new Recording('claude-code-sessions-linux-hooks');

const says = ({ status, verified }: ObservedSession) =>
  status + (verified ? '' : '?');

interface Look {
  time: number;
  tile: ObservedSession | undefined;
}
/** A look every 100 ms. The hub reads once a second, from `offset` on. */
async function looks(offset: number, withHooks: boolean): Promise<Look[]> {
  const played = new Played(recording, offset);
  const { sources, faults } = played.watched('linux');
  const all: Look[] = [];
  const events = [...recording.hooks];
  while (played.time < recording.changes.at(-1)! + 3000) {
    await played.clock.pass(100);
    while (events.length > 0 && events[0].at <= played.time) {
      const { event, sessionId, kind } = events.shift()!;
      const said = saysOf('claude', event, kind);
      const now = {
        wall: played.clock.wall(),
        elapsed: played.clock.elapsed(),
      };
      if (withHooks && said) sources.hear('claude', sessionId, said, now);
    }
    all.push({ time: played.time, tile: sources.sessions().at(-1) });
  }
  expect(faults).toEqual([]);
  return all;
}
const during = (all: Look[], name: string) => {
  const { from, to } = recording.situations.find((s) => s.name === name)!;
  return all.filter(({ time }) => time >= from && time < to);
};
const shown = (all: Look[], name: string) =>
  during(all, name)
    .map(({ tile }) => (tile ? says(tile) : 'nothing'))
    .filter((word, i, list) => word !== list[i - 1]);

const OFFSETS = [0, 250, 500, 750];

describe('the hooks of Claude Code', () => {
  it('have said something in every situation but those without a turn', () => {
    const silent = recording.situations
      .filter(({ from, to }) =>
        recording.hooks.every(({ at }) => at < from || at > to)
      )
      .map(({ name }) => name);
    expect(silent).toEqual(['new-session', 'menu', 'normal-end']);
    expect(recording.situations).toHaveLength(14);
  });

  it.each(OFFSETS)(
    'change one tile of all of them, read from %i ms on: the dialog of auto mode gets its kind',
    async (offset) => {
      const [without, with_] = [
        await looks(offset, false),
        await looks(offset, true),
      ];
      for (const { name } of recording.situations) {
        if (name === 'auto-mode-dialog') continue;
        expect(shown(with_, name), name).toEqual(shown(without, name));
        for (const { tile } of during(with_, name))
          expect(tile?.statusSource ?? 'registry', name).toBe('registry');
      }
      const name = 'auto-mode-dialog';
      expect(shown(without, name)).toContain('awaiting-input?');
      expect(shown(without, name)).not.toContain('awaiting-input');
      const seen = shown(with_, name);
      const probably = seen.indexOf('awaiting-input?');
      expect(seen.slice(probably, probably + 3)).toEqual([
        'awaiting-input?',
        'awaiting-input',
        'awaiting-permission',
      ]);
    }
  );

  it.each(['helper-permission', 'helper-in-background'])(
    'end no wait of a helper with the Stop of its chat: %s',
    async (name) => {
      const { from, to } = recording.situations.find((s) => s.name === name)!;
      const events = recording.hooks.filter(({ at }) => at >= from && at <= to);
      const asked = events.find(({ event }) => event === 'PermissionRequest')!;
      const stopped = events.find(({ event }) => event === 'Stop')!;
      // The order that makes the end of a turn no news: it is in the recording.
      expect(stopped.at).toBeGreaterThan(asked.at);
      const all = await looks(0, true);
      const after = all.filter(
        ({ time }) => time > stopped.at + 1100 && time < stopped.at + 4000
      );
      expect(after.length).toBeGreaterThan(20);
      for (const { tile } of after)
        expect(says(tile!)).toBe('awaiting-permission');
    }
  );

  it('make no wait where nobody can be asked, although one says that it asks', async () => {
    const name = 'no-person';
    const { from, to } = recording.situations.find((s) => s.name === name)!;
    expect(
      recording.hooks.some(
        ({ at, event }) => at > from && at < to && event === 'PermissionRequest'
      )
    ).toBe(true);
    for (const offset of OFFSETS)
      for (const word of shown(await looks(offset, true), name))
        expect(word).not.toMatch(/^awaiting/);
  });

  it('say about a question that it is a permission, and the file knows better', async () => {
    const { from, to } = recording.situations.find(
      (s) => s.name === 'question'
    )!;
    expect(
      recording.hooks
        .filter(({ at }) => at > from && at < to)
        .map(({ event, kind }) => kind ?? event)
    ).toEqual([
      'PermissionRequest',
      'permission_prompt',
      'PostToolUse',
      'Stop',
    ]);
    const seen = shown(await looks(0, true), 'question');
    expect(seen).toContain('awaiting-input');
    expect(seen.join()).not.toContain('permission');
  });
});
