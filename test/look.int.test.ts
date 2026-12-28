import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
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
