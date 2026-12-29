import { spawnSync } from 'child_process';
import * as path from 'path';
import { describe, expect, it } from 'vitest';

/** `pnpm verify` as a process. What its arguments mean is in verify.test.ts. */

const SCRIPT = path.resolve(__dirname, '../scripts/verify.mjs');

const verify = (...args: string[]) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

describe('scripts/verify.mjs', () => {
  it.each([
    ['--skip=lnt', "verify: unknown step 'lnt'. Steps: install, "],
    ['--shard=3/2', "verify: wrong shard '3/2'."],
    ['--fast', "verify: unknown argument '--fast'."],
  ])('ends with a message and 2 for %s, and runs nothing', (arg, message) => {
    const r = verify(arg);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain(message);
    expect(r.stderr.trim().split('\n')).toHaveLength(1);
    expect(r.stdout).toBe('');
  });

  it('runs what is left, and its last line says what it did not check', () => {
    const r = verify('--only=raw-values');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('raw-values ok');
    expect(r.stdout).not.toContain('lint ok');
    expect(r.stdout.trim().split('\n').at(-1)).toMatch(
      /^verify: passed in [\d.]+ s, but NOT CHECKED: install, build-core, .*smoke-install\.$/
    );
  });
});

it.runIf(process.platform === 'win32')('EXPERIMENT: fails on purpose', () => {
  expect('this shard').toBe('green');
});
