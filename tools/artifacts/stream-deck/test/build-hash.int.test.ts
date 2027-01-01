import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runtimeAvailable } from '@m-control/test-support';

/**
 * Guards what the build hashes react to and, as important, what they ignore.
 *
 * Runs wherever PowerShell exists, not only on Windows: PowerShell 7 randomises
 * string hashing per process, so a plain hashtable really does come out in a
 * different order from run to run there. The hashes of real, rendered builds
 * are covered in check-mode-hashes.int.test.ts.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const POWERSHELL = process.platform === 'win32' ? 'powershell' : 'pwsh';

const q = (s: string) => s.replace(/'/g, "''");

function ps(snippet: string): string {
  const libs = ['Spec', 'Actions', 'Generate', 'BuildHash'].map(
    (lib) => `. '${q(path.join(TOOL_DIR, 'lib', `${lib}.ps1`))}'`
  );
  const script = [
    'Set-StrictMode -Version Latest',
    "$ErrorActionPreference = 'Stop'",
    ...libs,
    snippet,
  ].join('\n');
  const r = spawnSync(
    POWERSHELL,
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
  );
  if (r.status !== 0) {
    throw new Error(`${POWERSHELL} failed: ${r.stderr || r.stdout}`);
  }
  return r.stdout.trim();
}

/** The canonical form of each PowerShell expression, from one process. */
function canonical(...expressions: string[]): string[] {
  const out = ps(
    expressions.map((e) => `ConvertTo-CanonicalJson (${e})`).join('\n')
  );
  return out.split(/\r?\n/);
}

describe.skipIf(!runtimeAvailable(TOOL_DIR))('stream-deck build hash', () => {
  describe('canonical form', () => {
    it('sorts keys at every level, by ordinal, and keeps the array order', () => {
      const [form] = canonical(
        `[ordered]@{ b = 1; a = [ordered]@{ z = $null; Z2 = $true }; _ = @('y', 'x'); B2 = 1.5 }`
      );
      expect(form).toBe(
        '{"B2":1.5,"_":["y","x"],"a":{"Z2":true,"z":null},"b":1}'
      );
    }, 60_000);

    it('is the same for a hashtable, an ordered one and parsed JSON', () => {
      const [hashtable, ordered, parsed] = canonical(
        `@{ Name = 'N'; UUID = 'U'; Version = '1.0'; List = @(@{ a = 1; b = 2 }) }`,
        `[ordered]@{ Version = '1.0'; List = @([ordered]@{ b = 2; a = 1 }); UUID = 'U'; Name = 'N' }`,
        `'{"UUID":"U","List":[{"b":2,"a":1}],"Name":"N","Version":"1.0"}' | ConvertFrom-Json`
      );
      expect(ordered).toBe(hashtable);
      expect(parsed).toBe(hashtable);
    }, 60_000);

    it('keeps values apart that only look alike', () => {
      const forms = canonical(
        `@{ v = 1 }`,
        `@{ v = '1' }`,
        `@{ v = @(1) }`,
        `@{ v = @(1, 2) }`,
        `@{ v = @(2, 1) }`,
        `@{ v = @() }`,
        `@{ v = @(, @()) }`,
        `@{ v = @{} }`,
        `@{ v = $null }`,
        `@{ v = '' }`,
        `@{ v = $true }`,
        `@{ v = 'true' }`,
        `@{ v = 'a","w":"b' }`,
        `@{ v = 'a'; w = 'b' }`,
        `@{ v = 'back\\slash' }`,
        `@{ V = 1 }`,
        `'{"Keys":1,"Count":2}' | ConvertFrom-Json`,
        `@{ Keys = 1; Count = 3 }`,
        `@{ v = 'back\\\\slash' }`,
        `@{}`
      );
      expect(forms).toHaveLength(20);
      expect(new Set(forms).size).toBe(20);
    }, 60_000);

    it('gives a generated action the same form in every process', () => {
      const build = () =>
        ps(`
          $action = [pscustomobject]@{ type = 'multimedia'; index = 4 }
          $built = New-DeckAction -Action $action -ActionId 'id' -Context @{ Unused = 1 }
          ConvertTo-CanonicalJson $built
        `);
      const first = build();
      expect(first).toContain(
        '"Plugin":{"Name":"Multimedia","UUID":"com.elgato.streamdeck.system.multimedia","Version":"1.0"}'
      );
      expect(build()).toBe(first);
      expect(build()).toBe(first);
    }, 60_000);
  });

  // The device serial is part of the build, so a machine with several devices
  // only gets the same hash every time if the same device is chosen.
  describe('choice of the device', () => {
    // By ordinal, not by culture: that would put 'alpha' before 'Beta'.
    const PROFILES = [
      'Beta',
      'Gamma',
      'Work 10',
      'Work 2',
      'Zeta',
      'alpha',
      'delta',
      'omega',
    ];

    /**
     * The device chosen from ever fewer profiles, as the profile it came from:
     * all of them, then all but the first, and so on. A hashtable does not come
     * out sorted for every one of these, whatever order it uses.
     */
    function chosen(model: (index: number) => string, args: string): string[] {
      const bundles = PROFILES.map(
        (name, i) =>
          `@{ Name = '${name}'; Device = [pscustomobject]@{ UUID = '${name}'; Model = '${model(i)}' } }`
      ).join(', ');
      return ps(`
        $all = @(${bundles})
        for ($from = 0; $from -lt $all.Count; $from++) {
          $bundles = @{}
          # Backwards, so that the order of insertion is wrong too.
          for ($i = $all.Count - 1; $i -ge $from; $i--) {
            $bundles[$all[$i].Name] = @{ Device = $all[$i].Device }
          }
          $bundles['No device'] = @{ Device = $null }
          (Resolve-DeviceBlock -Bundles $bundles ${args}).UUID
        }
      `).split(/\r?\n/);
    }

    it('takes the first profile by name', () => {
      expect(chosen(() => 'M', `-ProfileName 'New'`)).toEqual(PROFILES);
    }, 60_000);

    it('takes the first profile with the preferred model, if there is one', () => {
      const model = (i: number) => (i % 2 === 0 ? 'Other' : 'Wanted');
      expect(chosen(model, `-ProfileName 'New' -PreferModel 'Wanted'`)).toEqual(
        PROFILES.map((_, i) => PROFILES[i % 2 === 0 ? i + 1 : i])
      );
      expect(chosen(model, `-ProfileName 'New' -PreferModel 'None'`)).toEqual(
        PROFILES
      );
    }, 60_000);

    it("takes the profile's own device before any other", () => {
      expect(
        chosen(
          (i) => (i === 0 ? 'Wanted' : 'Other'),
          `-ProfileName 'omega' -PreferModel 'Wanted'`
        )
      ).toEqual(PROFILES.map(() => 'omega'));
    }, 60_000);

    it('says what to do when no profile has a device', () => {
      expect(() =>
        ps(`Resolve-DeviceBlock -Bundles @{} -ProfileName 'New'`)
      ).toThrow(/Open the Stream Deck app once/);
    }, 60_000);
  });

  describe('of a staged bundle', () => {
    const HOME = '00000000-0000-0000-0000-0000000000aa';
    const MEDIA = '00000000-0000-0000-0000-0000000000bb';
    const LAUNCHER = 'Do-Thing-00000000.vbs';

    interface Hashes {
      build: string;
      pages: Record<string, string>;
    }

    let root: string;

    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-hash-'));
    });

    afterEach(() => {
      fs.rmSync(root, { recursive: true, force: true });
    });

    /** Writes a bundle shaped like Build-DeckProfile's; `files` overrides. */
    function bundle(name: string, files: Record<string, string> = {}): string {
      const dir = path.join(root, name);
      const all: Record<string, string> = {
        'manifest.json': '{"Name":"P","Device":{"Model":"M","UUID":"S"}}',
        [`Profiles/${HOME.toUpperCase()}/manifest.json`]:
          '{"Name":"","Icon":"","List":["a","b"]}',
        [`Profiles/${HOME.toUpperCase()}/Images/key-0_0.png`]: 'home pixels',
        [`Profiles/${MEDIA.toUpperCase()}/manifest.json`]: '{"Name":"media"}',
        [`Profiles/${MEDIA.toUpperCase()}/Images/key-0_0.png`]: 'media pixels',
        ...files,
      };
      for (const [rel, content] of Object.entries(all)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.writeFileSync(path.join(dir, rel), content);
      }
      return dir;
    }

    /** Hashes several bundles in one process, to keep the suite fast. */
    function hashAll(...builds: { dir: string; launcher?: string }[]) {
      const calls = builds.map(
        ({ dir, launcher = 'run it' }) => `
          Get-DeckBuildHash -BundleDir '${q(dir)}' \`
            -PageGuids @{ home = '${HOME}'; media = '${MEDIA}' } \`
            -Launchers ([ordered]@{ '${q(path.join(root, LAUNCHER))}' = '${q(launcher)}' }) |
            ConvertTo-Json -Compress`
      );
      return ps(calls.join('\n'))
        .split(/\r?\n/)
        .map((line) => {
          const h = JSON.parse(line) as { Build: string; Pages: object };
          return { build: h.Build, pages: h.Pages } as Hashes;
        });
    }

    it('ignores the staging folder and the property order', () => {
      const [a, b] = hashAll(
        { dir: bundle('one') },
        {
          dir: bundle('another-name', {
            'manifest.json': '{"Device":{"UUID":"S","Model":"M"},"Name":"P"}',
            [`Profiles/${HOME.toUpperCase()}/manifest.json`]:
              '{"List":["a","b"],"Icon":"","Name":""}',
          }),
        }
      );
      expect(a.build).toMatch(/^[0-9a-f]{64}$/);
      expect(Object.keys(a.pages)).toEqual(['home', 'media']);
      expect(a.pages.home).toMatch(/^[0-9a-f]{64}$/);
      expect(b).toEqual(a);
    }, 60_000);

    it('points a changed page file at that page only', () => {
      const page = `Profiles/${HOME.toUpperCase()}`;
      const [base, ...changed] = hashAll(
        { dir: bundle('base') },
        // The same image name with other pixels: only the image differs.
        { dir: bundle('px', { [`${page}/Images/key-0_0.png`]: 'other' }) },
        { dir: bundle('extra', { [`${page}/Images/key-0_1.png`]: 'new' }) },
        {
          dir: bundle('order', {
            [`${page}/manifest.json`]: '{"Name":"","Icon":"","List":["b","a"]}',
          }),
        }
      );
      expect(changed).toHaveLength(3);
      for (const c of changed) {
        expect(c.build).not.toBe(base.build);
        expect(c.pages.home).not.toBe(base.pages.home);
        expect(c.pages.media).toBe(base.pages.media);
      }
    }, 60_000);

    it('covers the bundle manifest and the launchers in the build hash', () => {
      const [base, manifest, launcher] = hashAll(
        { dir: bundle('base') },
        {
          dir: bundle('renamed', {
            'manifest.json': '{"Name":"Q","Device":{"Model":"M","UUID":"S"}}',
          }),
        },
        { dir: bundle('launcher'), launcher: 'run something else' }
      );
      expect(manifest.build).not.toBe(base.build);
      expect(launcher.build).not.toBe(base.build);
      expect(launcher.build).not.toBe(manifest.build);
      expect(manifest.pages).toEqual(base.pages);
      expect(launcher.pages).toEqual(base.pages);
    }, 60_000);

    it('fails on a manifest it cannot read instead of hashing nothing', () => {
      const dir = bundle('broken', { 'manifest.json': '{"Name":' });
      expect(() => hashAll({ dir })).toThrow(/manifest\.json/);
    }, 60_000);
  });
});
