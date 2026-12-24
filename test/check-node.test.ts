import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** scripts/check-node.mjs, which both installers run before they change anything. */

const SCRIPTS = path.resolve(__dirname, '..', 'scripts');

describe('check-node', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'check-node-'));
    fs.mkdirSync(path.join(root, 'scripts'));
    fs.copyFileSync(
      path.join(SCRIPTS, 'check-node.mjs'),
      path.join(root, 'scripts', 'check-node.mjs')
    );
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  /** Runs the check in a repo whose .nvmrc asks for `major`. */
  function check(major: number) {
    fs.writeFileSync(path.join(root, '.nvmrc'), `${major}\n`);
    return spawnSync(
      process.execPath,
      [path.join(root, 'scripts', 'check-node.mjs')],
      { encoding: 'utf8' }
    );
  }

  const running = Number(process.versions.node.split('.')[0]);

  it.each([
    ['the same major version', running],
    ['a newer one than needed', running - 1],
  ])('accepts %s', (_label, needed) => {
    const r = check(needed);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(process.version);
  });

  it('refuses an older one, and says what is needed and what was found', () => {
    const r = check(running + 1);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`Node.js ${running + 1} or newer`);
    expect(r.stderr).toContain(process.version);
  });
});

// The installers themselves never run in a test: they write to the home.
describe('the installers check Node before they change anything', () => {
  const read = (name: string) =>
    fs.readFileSync(path.join(SCRIPTS, name), 'utf-8');

  it.each([
    [
      'install.ps1',
      /^node \(Join-Path \$PSScriptRoot "check-node\.mjs"\)\r?\nif \(\$LASTEXITCODE -ne 0\) \{ exit 1 \}$/m,
      /^\s*yarn install$/m,
    ],
    [
      'install.sh',
      // On a line of its own: `|| …` or an `if` around it would disarm set -e.
      /^node "\$SCRIPT_DIR\/check-node\.mjs"$/m,
      /&& yarn install\)$/m,
    ],
  ])('%s', (name, check, firstChange) => {
    const text = read(name);
    expect(text).toMatch(check);
    expect(text).toMatch(firstChange);
    expect(text.search(check)).toBeLessThan(text.search(firstChange));
  });

  it.each(['install.ps1', 'install.sh'])('%s names no version', (name) => {
    expect(read(name)).not.toMatch(/Node\.js \d/);
  });
});
