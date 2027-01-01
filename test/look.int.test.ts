import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * How scripts/look.mjs says that it cannot start Chrome. `pnpm verify` skips the step
 * only when there is no Chrome, so one that is broken must not look like that. The
 * checks themselves plant their own mistakes on every run.
 */

const SCRIPT = path.resolve(__dirname, '..', 'scripts', 'look.mjs');

vi.setConfig({ testTimeout: 60_000 });

let dir: string;
let broken: string;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'look-'));
  // On Windows this is no program at all, and elsewhere one that ends at once.
  broken = path.join(dir, 'chrome.exe');
  fs.writeFileSync(
    broken,
    '#!/bin/sh\necho "a library is missing" >&2\nexit 1\n'
  );
  fs.chmodSync(broken, 0o755);
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
});

function look(chrome: string, ...args: string[]) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    encoding: 'utf8',
    env: { ...process.env, LOOK_CHROME: chrome },
  });
}

describe('the built page that it looks at', async () => {
  const { whyNotBuilt } = (await import(
    pathToFileURL(path.resolve(__dirname, '../scripts/look/kitchen-sink.mjs'))
      .href
  )) as { whyNotBuilt: (root: string) => string | undefined };

  it('has to be there, and not to be older than its sources', () => {
    const root = path.join(dir, 'repo');
    const source = path.join(root, 'apps/dashboard/src/tile/tile.css');
    const page = path.join(root, 'apps/dashboard/dist/browser/index.html');
    for (const file of [
      source,
      page,
      path.join(root, 'packages/tokens/src/sizes.ts'),
    ]) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, '');
    }
    const later = new Date(Date.now() + 60_000);
    fs.utimesSync(page, later, later);
    expect(whyNotBuilt(root)).toBeUndefined();
    fs.utimesSync(source, later, new Date(later.getTime() + 1000));
    expect(whyNotBuilt(root)).toContain('tile.css');
    expect(whyNotBuilt(root)).toContain("Run 'pnpm build' first");
    fs.rmSync(page);
    expect(whyNotBuilt(root)).toContain('there is no built page');
  });
});

describe('pnpm look', () => {
  it('has no Chrome to use when the file is not there', () => {
    const none = path.join(dir, 'none.exe');
    expect(look(none, '--probe').status).toBe(1);
    const r = look(none);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('there is no Google Chrome');
  });

  it('runs, and fails with the reason, when Chrome does not start', () => {
    expect(look(broken, '--probe').status).toBe(0);
    const r = look(broken);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('it did not start');
    if (process.platform !== 'win32') {
      expect(r.stderr).toContain('a library is missing');
    }
  });

  it('refuses an argument that it does not know', () => {
    const r = look(broken, '--pages=x.html');
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("unknown argument '--pages=x.html'");
  });
});
