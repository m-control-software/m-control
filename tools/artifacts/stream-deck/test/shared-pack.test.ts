import * as fs from 'fs';
import * as path from 'path';
import { expect, it } from 'vitest';

const SHARED = path.resolve(__dirname, '..', 'specs', 'shared.deck.json');

/** Every action in a spec, at any depth: long presses and folders hold more. */
function actions(value: unknown): Array<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) return [];
  const own = value as Record<string, unknown>;
  const nested = Object.values(own).flatMap(actions);
  return typeof own.type === 'string' ? [own, ...nested] : nested;
}

it('no key of the shared pack stores a path in the folder of this tool', () => {
  // An installed m-control is in a folder with its version (ADR-0016), and old
  // versions are deleted. The profile on the device would point there.
  const all = actions(JSON.parse(fs.readFileSync(SHARED, 'utf-8')));
  expect(all.length).toBeGreaterThan(20);
  expect(
    all.filter((action) => action.type === 'script' || 'file' in action)
  ).toEqual([]);
});
