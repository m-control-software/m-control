import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ToolRun,
  expectProtocol,
  runTool,
  runtimeAvailable,
} from '@m-control/test-support';

/**
 * Guards what an unusable config or request may print.
 *
 * A value of the wrong type can be a token in the wrong place, and a request
 * holds the whole config. An error names the key and the type, never the value.
 * The tool stops before it looks at the machine, so this runs everywhere.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const TOKEN = 'fake-token-4f1c9a';

function expectNoToken(run: ToolRun): void {
  expect(run.stdout + run.stderr).not.toContain(TOKEN);
}

describe.skipIf(!runtimeAvailable(TOOL_DIR))('stream-deck bad config', () => {
  let packs: string[];

  beforeEach(() => {
    packs = ['one', 'two'].map((name) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-pack-'));
      fs.writeFileSync(path.join(dir, `${name}.deck.json`), '{');
      return dir;
    });
  });

  afterEach(() => {
    for (const dir of packs) fs.rmSync(dir, { recursive: true, force: true });
  });

  function run(config: Record<string, unknown>): ToolRun {
    const result = runTool(TOOL_DIR, {
      config: {
        'stream-deck.profileName': 'Test',
        'stream-deck.packDirs': packs,
        ...config,
      },
      input: { check: 'true' },
    });
    expectProtocol(result, 'stream-deck');
    return result;
  }

  it.each<[string, unknown, string]>([
    ['an object', { token: TOKEN }, 'it is an object'],
    ['a number', 42, 'it is a number'],
    ['a boolean', false, 'it is a boolean'],
    ['an empty object', {}, 'it is an object'],
    ['one wrong entry', [{ token: TOKEN }], 'entry 1 is an object'],
    ['a later wrong entry', ['ok', [TOKEN], 7], 'entry 2 is an array'],
    ['one null entry', [null], 'entry 1 is null'],
  ])(
    'refuses packDirs that is %s',
    (_name, packDirs, found) => {
      const r = run({ 'stream-deck.packDirs': packDirs });

      expect(r.error, r.stdout).toMatchObject({
        code: 'CONFIG_INVALID',
        recoverable: true,
      });
      expect(r.error!.message).toContain('tools.stream-deck.packDirs');
      expect(r.error!.message).toContain(found);
      expectNoToken(r);
    },
    60_000
  );

  it.each([
    'profileName',
    'profilesRoot',
    'deviceModel',
    'backupDir',
    'launchersDir',
  ])(
    'refuses %s that is not a string',
    (key) => {
      for (const value of [{ token: TOKEN }, [TOKEN]]) {
        const r = run({ [`stream-deck.${key}`]: value });

        expect(r.error, r.stdout).toMatchObject({
          code: 'CONFIG_INVALID',
          recoverable: true,
        });
        expect(r.error!.message).toContain(`tools.stream-deck.${key}`);
        expectNoToken(r);
      }
    },
    60_000
  );

  // Each pack holds a broken spec, and the error names the first one loaded. So
  // it proves that the directories arrived, without building anything.
  it.each<[string, () => unknown, number]>([
    ['a string', () => packs[0], 1],
    ['a string with two entries', () => packs.join(';'), 2],
    ['an array with one entry', () => [packs[0]], 1],
    ['an array with two entries', () => packs, 2],
  ])(
    'accepts packDirs that is %s',
    (_name, packDirs, count) => {
      const r = run({ 'stream-deck.packDirs': packDirs() });

      const found = r.events.find((e) => e.type === 'log')!.payload;
      const { specs } = found.data as { specs: string[] };
      const own = specs.filter((s) => /(one|two)\.deck\.json$/.test(s));
      expect(own).toHaveLength(count);
      expect(r.error!.message).toContain('Invalid JSON in spec');
    },
    60_000
  );

  it('still counts null and empty values as not set', () => {
    for (const packDirs of [null, '', []]) {
      const r = run({
        'stream-deck.packDirs': packDirs,
        'stream-deck.deviceModel': null,
      });
      expect(r.error!.code, r.stdout).toBe('CONFIG_MISSING');
    }
  }, 60_000);

  it('does not print a token that packDirs holds as a string', () => {
    for (const packDirs of [TOKEN, [TOKEN, packs[0]]]) {
      expectNoToken(run({ 'stream-deck.packDirs': packDirs }));
    }
  }, 60_000);

  it.each([
    ['cut off', `{"context":{"config":{"token":"${TOKEN}"`],
    ['a bare word', TOKEN],
    ['broken in the middle', `{"context":{"config":{"t":"x" ${TOKEN}}}}`],
  ])(
    'quotes nothing of a request that is %s',
    (_name, stdin) => {
      const r = runTool(TOOL_DIR, { stdin });

      expectProtocol(r, 'stream-deck');
      expect(r.error).toMatchObject({
        code: 'INVALID_REQUEST',
        recoverable: false,
      });
      expect(r.error!.message).toContain('not valid JSON');
      expectNoToken(r);
    },
    60_000
  );
});
