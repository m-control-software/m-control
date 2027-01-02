// `pnpm mutation`: runs StrykerJS in a throwaway home folder, once for each config
// below, and passes its exit code on. It stops at the first that fails. It is the only
// supported way to start Stryker. `--only=<part>` runs one: CI has a job for each.
//
// core keeps its config, which holds tokens, in the home folder. A test that writes
// a config, or a mutant that puts it in the wrong place, must never reach the real
// one. The folder is new for each run, so that no run sees what another one left.
//
// Only Stryker gets this home: pnpm needs the real one for its own files.
// vitest.mutation.config.mts refuses to run without M_CONTROL_MUTATION_HOME.

import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** One for each part with a score of its own. */
const CONFIGS = new Map([
  ['core', 'stryker.config.mjs'],
  ['agents', 'stryker.agents.config.mjs'],
  ['agents-claude', 'stryker.agents-claude.config.mjs'],
]);

const [argument, ...more] = process.argv.slice(2);
const only = CONFIGS.get(/^--only=(.+)$/.exec(argument)?.[1]);
if (argument !== undefined && (!only || more.length > 0)) {
  const known = [...CONFIGS.keys()].map((part) => `--only=${part}`);
  console.error(
    `mutation: unknown argument '${only ? more[0] : argument}'. It takes ${known.join(' or ')}, or ` +
      `nothing for all. For anything else, change ${[...CONFIGS.values()].join(' or ')}.`
  );
  process.exit(2);
}

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const stryker = join(
  repoRoot,
  'node_modules/@stryker-mutator/core/bin/stryker.js'
);

const home = mkdtempSync(join(tmpdir(), 'mctl-mutation-'));
process.on('exit', () => {
  try {
    // The workers of Stryker can still be closing their files on Windows.
    rmSync(home, { recursive: true, force: true, maxRetries: 10 });
  } catch (err) {
    // An error thrown here would hide the exit code of Stryker.
    console.error(
      `mutation: cannot remove ${home} (${err.message}). Delete it yourself.`
    );
  }
});

/** The signal that asked for the end, if one did. */
let stoppedBy;
let child;

function start([config, ...next]) {
  child = spawn(process.execPath, [stryker, 'run', config], {
    cwd: repoRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      // config.ts reads USERPROFILE on Windows, and os.homedir() elsewhere.
      HOME: home,
      USERPROFILE: home,
      M_CONTROL_MUTATION_HOME: home,
    },
  });
  child.on('error', (err) => {
    console.error(`mutation: cannot start Stryker: ${err.message}`);
    process.exit(1);
  });
  child.on('close', (code, signal) => {
    const exitCode = code ?? 128 + constants.signals[signal];
    if (exitCode !== 0 || next.length === 0) process.exit(exitCode);
    // Not all of it was run, so it is no success.
    if (stoppedBy) process.exit(128 + constants.signals[stoppedBy]);
    start(next);
  });
}

// A signal must not end this script before Stryker, or the folder stays behind.
// The terminal sends Ctrl+C to Stryker too, and a second one would make it skip
// its own cleanup. SIGTERM comes to this script alone.
for (const signal of ['SIGINT', 'SIGHUP', 'SIGTERM']) {
  process.on(signal, () => {
    stoppedBy = signal;
    if (signal === 'SIGTERM') child.kill(signal);
  });
}

start(only ? [only] : [...CONFIGS.values()]);
