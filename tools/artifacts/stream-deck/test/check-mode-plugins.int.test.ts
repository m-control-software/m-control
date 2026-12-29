import * as fs from 'fs';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ToolRun, expectProtocol } from '@m-control/test-support';
import {
  Sandbox,
  createSandbox,
  removeSandbox,
  runTool,
  streamDeckRunning,
  windowsOnly,
} from './check-mode-sandbox';

windowsOnly('stream-deck check mode', () => {
  let sandbox: Sandbox;
  let appDir: string;
  let config: Record<string, string>;

  beforeEach(() => {
    sandbox = createSandbox();
    ({ appDir, config } = sandbox);
  });

  afterEach(() => removeSandbox(sandbox));

  /** The shared pack needs these two, in requires.plugins and with its keys. */
  describe('plugins', () => {
    const MUTEDECK = 'com.mutedeck.plugin';
    const AUDIO_MUTE = 'com.fredemmott.micmutetoggle';

    const install = (uuid: string) =>
      fs.mkdirSync(path.join(appDir, 'Plugins', `${uuid}.sdPlugin`), {
        recursive: true,
      });

    function run(check = 'true'): ToolRun {
      const r = runTool(config, { check });
      expectProtocol(r, 'stream-deck');
      expect(r.status, r.stdout).toBe(0);
      return r;
    }

    const pluginWarnings = (r: ToolRun) =>
      r.events
        .filter((e) => e.type === 'log' && e.payload.level === 'warn')
        .map((e) => String(e.payload.message))
        .filter((message) => /plugin/i.test(message));

    it('warns about a missing one, and builds the same profile', () => {
      install(MUTEDECK);
      const missing = run();

      expect(missing.result!.missingPlugins).toEqual([
        {
          uuid: AUDIO_MUTE,
          name: 'Audio Mute',
          packs: ['shared'],
          keys: [expect.stringMatching(/^[a-z-]+ \[\d,\d\]$/)],
        },
      ]);
      expect(missing.result!.missingBin).toEqual([]);
      expect(pluginWarnings(missing)).toEqual([
        expect.stringContaining(`${AUDIO_MUTE}.sdPlugin`),
      ]);

      install(AUDIO_MUTE);
      const complete = run();
      expect(complete.result!.missingPlugins).toEqual([]);
      expect(pluginWarnings(complete)).toEqual([]);

      // Nothing is left out of the build because of a missing plugin.
      for (const field of ['keyCount', 'buildHash', 'pageHashes']) {
        expect(missing.result![field]).toEqual(complete.result![field]);
      }
    }, 120_000);

    it('warns on a real install too, and installs', () => {
      if (streamDeckRunning()) {
        console.warn('The Stream Deck app runs; install not checked.');
        return;
      }
      install(MUTEDECK);
      const r = run('false');

      expect(r.result).toMatchObject({
        installed: true,
        missingPlugins: [{ uuid: AUDIO_MUTE }],
        missingBin: [],
      });
      expect(pluginWarnings(r)).toHaveLength(1);
    }, 60_000);

    it('says once that they could not be checked without the folder', () => {
      const r = run();

      expect(r.result!.missingPlugins).toBeNull();
      expect(pluginWarnings(r)).toEqual([
        expect.stringContaining('could not be checked'),
      ]);
    }, 60_000);
  });
});
