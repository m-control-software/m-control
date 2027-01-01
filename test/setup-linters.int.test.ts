import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** What scripts/setup-linters.mjs does when the PowerShell Gallery fails. Nothing is installed, and nobody is asked. */

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'setup-linters-'));
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const failed = (why: string) =>
  `Install-PSResource: '${why}' Request sent: 'https://gallery.test/api/v2/package/PSScriptAnalyzer/1.0.0'`;
// The first one is from a CI run. The second one is in the language of the system.
const BAD_GATEWAY = failed(
  'Response status code does not indicate success: 502 (Bad Gateway).'
);
const NO_ANSWER = failed(
  'Der angegebene Host ist unbekannt. (gallery.test:443)'
);
const NOT_FOUND = failed(
  'Response status code does not indicate success: 404 (Not Found).'
);
const WRONG_HASH = 'Install-PSResource: The hash of the package is wrong.';

/** Runs the script. Each `pwsh` fails with the next of these words, and is fine when there are none left. */
function setUp(words: string[]) {
  const trap = path.join(dir, 'trap.cjs').replaceAll('\\', '/');
  const log = path.join(dir, 'log');
  fs.writeFileSync(
    trap,
    `const fs = require('fs'), words = ${JSON.stringify(words)};
     const note = (what) => fs.appendFileSync(${JSON.stringify(log)}, what + ' ');
     require('child_process').spawnSync = (command) => {
       note(command);
       const stderr = command === 'pwsh' ? words.shift() : undefined;
       return { status: stderr ? 1 : 0, stdout: '', stderr };
     };
     Atomics.wait = (array, index, value, ms) => note(ms / 1000);
     require('module').syncBuiltinESMExports();`
  );
  const { status, stderr } = spawnSync(
    process.execPath,
    [path.resolve(__dirname, '../scripts/setup-linters.mjs')],
    {
      encoding: 'utf-8',
      env: { ...process.env, NODE_OPTIONS: `--require "${trap}"` },
    }
  );
  const [, ...steps] = fs.readFileSync(log, 'utf-8').trim().split(' ');
  return { status, stderr, steps: steps.join(' ') };
}

describe('setup-linters.mjs', () => {
  it('tries again after a pause when the gallery fails or does not answer', () => {
    const { status, stderr, steps } = setUp([BAD_GATEWAY, NO_ANSWER]);
    expect(status, stderr).toBe(0);
    expect(steps).toBe('pwsh 5 pwsh 15 pwsh');
    expect(stderr).toContain(BAD_GATEWAY);
    expect(stderr).toContain('did not answer. Try 2 of 4 comes in 5 s.');
  });

  it('gives up after four tries, and says why', () => {
    const { status, stderr, steps } = setUp(Array(9).fill(BAD_GATEWAY));
    expect(status).toBe(1);
    expect(steps).toBe('pwsh 5 pwsh 15 pwsh 30 pwsh');
    expect(stderr).toMatch(
      /'pwsh' failed \(exit 1\)\. The server failed or did not answer, 4 times\. Run this again later\.\n$/
    );
  });

  it.each([
    ['a version that is not there', NOT_FOUND],
    ['a wrong hash', WRONG_HASH],
  ])('does not try again for %s', (_, word) => {
    const { status, stderr, steps } = setUp([word]);
    expect(status).toBe(1);
    expect(steps).toBe('pwsh');
    expect(stderr).toMatch(/'pwsh' failed \(exit 1\)\.\n$/);
  });
});
