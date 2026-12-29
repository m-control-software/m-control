import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { describe } from 'vitest';
import { ToolRun, runTool as runToolProcess } from '@m-control/test-support';

/**
 * What the `check-mode*.int.test.ts` files share. They are several files because
 * Vitest runs files side by side and the tests of one file in a row, and each of
 * these tests builds all profiles once or more, at 4 to 5 seconds a time.
 *
 * The tool always loads the shared pack, and an `app` key whose app is not
 * installed fails the build. The fixture pack redefines those apps (a later
 * pack wins), so the build does not depend on what this machine has installed.
 */

export const TOOL_DIR = path.resolve(__dirname, '..');

// The tool is Windows-only: it drives %APPDATA%\Elgato and System.Drawing.
export const windowsOnly =
  process.platform === 'win32' ? describe : describe.skip;

export function runTool(
  config: Record<string, string>,
  input: Record<string, string>
): ToolRun {
  return runToolProcess(TOOL_DIR, { config, input });
}

/**
 * Writes a pack that points every app of the shared pack at notepad.exe,
 * except the ones in `keep`, which stay as the shared pack declares them.
 */
export function writeAppsPack(dir: string, keep: string[] = []): void {
  const shared = JSON.parse(
    fs.readFileSync(path.join(TOOL_DIR, 'specs', 'shared.deck.json'), 'utf-8')
  ) as { apps: Record<string, unknown> };
  const notepad = { candidates: ['%SYSTEMROOT%\\System32\\notepad.exe'] };
  fs.writeFileSync(
    path.join(dir, 'test-apps.deck.json'),
    JSON.stringify({
      specVersion: 1,
      pack: 'test-apps',
      apps: Object.fromEntries(
        Object.keys(shared.apps)
          .filter((app) => !keep.includes(app))
          .map((app) => [app, notepad])
      ),
    })
  );
}

/** The tool refuses to install while the app runs; CI never has it. */
export function streamDeckRunning(): boolean {
  const { stdout } = spawnSync(
    'tasklist',
    ['/FI', 'IMAGENAME eq StreamDeck.exe', '/NH'],
    { encoding: 'utf8' }
  );
  return stdout.includes('StreamDeck.exe');
}

export interface Sandbox {
  appDir: string;
  profilesRoot: string;
  packDir: string;
  stateDir: string;
  launchersDir: string;
  config: Record<string, string>;
}

/** Folders of its own for one test, and the config that points the tool at them. */
export function createSandbox(): Sandbox {
  // A folder of its own, because the tool looks for Plugins next to it.
  const appDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-app-'));
  const profilesRoot = path.join(appDir, 'ProfilesV3');
  const packDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-packs-'));
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-state-'));
  const launchersDir = path.join(stateDir, 'launchers');
  writeAppsPack(packDir);
  const config = {
    'stream-deck.profileName': 'MCtl Test',
    'stream-deck.profilesRoot': profilesRoot,
    'stream-deck.packDirs': packDir,
    // check=false may really install, and an install deletes launchers its
    // profile does not use. Never let that reach the user's own ones.
    'stream-deck.launchersDir': launchersDir,
    'stream-deck.backupDir': stateDir,
  };
  // One existing bundle, purely so the device serial is discoverable.
  const bundle = path.join(
    profilesRoot,
    'FIXTURE0-0000-0000-0000-000000000000.sdProfile'
  );
  fs.mkdirSync(bundle, { recursive: true });
  fs.writeFileSync(
    path.join(bundle, 'manifest.json'),
    JSON.stringify({
      Device: { Model: '20GBL9901', UUID: '@(1)[0000/000/FIXTURE]' },
      Name: 'Fixture',
      Pages: {
        Current: '00000000-0000-0000-0000-0000000000aa',
        Default: '00000000-0000-0000-0000-0000000000aa',
        Pages: ['00000000-0000-0000-0000-0000000000aa'],
      },
      Version: '3.0',
    })
  );
  return { appDir, profilesRoot, packDir, stateDir, launchersDir, config };
}

export function removeSandbox({ appDir, packDir, stateDir }: Sandbox): void {
  fs.rmSync(appDir, { recursive: true, force: true });
  fs.rmSync(packDir, { recursive: true, force: true });
  fs.rmSync(stateDir, { recursive: true, force: true });
}
