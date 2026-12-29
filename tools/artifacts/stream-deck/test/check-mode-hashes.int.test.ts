import * as fs from 'fs';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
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
  let packDir: string;
  let config: Record<string, string>;

  beforeEach(() => {
    sandbox = createSandbox();
    ({ packDir, config } = sandbox);
  });

  afterEach(() => removeSandbox(sandbox));

  /**
   * Every run is a process of its own and renders its icons again, so equal
   * hashes here also prove that the PNGs come out the same each time.
   */
  describe('build hashes', () => {
    interface Key {
      title: string;
      icon: Record<string, unknown>;
      action: Record<string, unknown>;
    }

    interface Hashes {
      buildHash: string;
      pageHashes: Record<string, string>;
    }

    let app: string;
    let keys: Record<'title' | 'icon' | 'app' | 'script', Key>;

    beforeEach(() => {
      app = path.join(packDir, 'One.exe');
      for (const file of ['One.exe', 'Two.exe', 'One.ps1', 'Two.ps1']) {
        fs.writeFileSync(path.join(packDir, file), '');
      }
      const website = { type: 'website', url: 'https://example.com' };
      keys = {
        title: { title: 'One', icon: { badge: 'A' }, action: website },
        icon: { title: 'Icon', icon: { badge: 'A' }, action: website },
        app: {
          title: 'App',
          icon: { badge: 'A' },
          action: { type: 'app', app: 'hash-app' },
        },
        script: {
          title: 'Script',
          icon: { badge: 'A' },
          action: { type: 'script', script: 'One.ps1' },
        },
      };
    });

    /** Builds the shared pack plus two pages, of which only one is edited. */
    function build(check = 'true'): Hashes {
      fs.writeFileSync(
        path.join(packDir, 'test-hash.deck.json'),
        JSON.stringify({
          specVersion: 1,
          pack: 'test-hash',
          accent: 'utility',
          apps: { 'hash-app': { candidates: [app] } },
          pages: {
            edited: {
              folder: { slot: '0,0' },
              keys: {
                '0,0': keys.title,
                '1,0': keys.icon,
                '2,0': keys.app,
                '3,0': keys.script,
              },
            },
            untouched: {
              folder: { slot: '1,0' },
              keys: {
                '0,0': {
                  title: 'Same',
                  icon: { badge: 'S' },
                  action: { type: 'website', url: 'https://example.com' },
                },
              },
            },
          },
        })
      );
      const run = runTool(config, { check });
      expect(run.status, run.stdout).toBe(0);
      // The serial is part of the build, but must never be printed.
      expect(run.stdout).not.toContain('[0000/000/FIXTURE]');
      const { buildHash, pageHashes } = run.result as unknown as Hashes;
      return { buildHash, pageHashes };
    }

    it('are the same for two builds, one per page, also when installing', () => {
      const first = build();

      expect(first.buildHash).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.keys(first.pageHashes)).toEqual(
        expect.arrayContaining(['home', 'edited', 'untouched'])
      );
      const pageHashes = Object.values(first.pageHashes);
      expect(new Set(pageHashes).size).toBe(pageHashes.length);
      for (const hash of pageHashes) expect(hash).toMatch(/^[0-9a-f]{64}$/);

      expect(build()).toEqual(first);
      if (!streamDeckRunning()) expect(build('false')).toEqual(first);
    }, 120_000);

    it.each<[string, () => void]>([
      ['title', () => (keys.title.title = 'Two')],
      // Same file name, same manifest: only the pixels differ.
      ['icon', () => (keys.icon.icon = { badge: 'B' })],
      ['app path', () => (app = path.join(packDir, 'Two.exe'))],
      ['script', () => (keys.script.action.script = 'Two.ps1')],
    ])(
      'show a changed %s, on its own page only',
      (_name, edit) => {
        const before = build();
        edit();
        const after = build();

        expect(after.buildHash).not.toBe(before.buildHash);
        const changed = Object.keys(before.pageHashes).filter(
          (page) => after.pageHashes[page] !== before.pageHashes[page]
        );
        expect(changed).toEqual(['edited']);
      },
      120_000
    );
  });
});
