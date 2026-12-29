// `pnpm verify` — the one definition of "green". CI runs exactly this script,
// so a local pass means the same checks CI runs have passed.
//
//   pnpm verify                   every step, in CI order
//   pnpm verify --from=test-unit  resume at a step after fixing a failure
//   pnpm verify --only=lint       a single step
//
// A step that needs something from outside of npm (ruff, pwsh + PSScriptAnalyzer, or
// Google Chrome) is REQUIRED when CI=true and skipped with a loud warning otherwise,
// so a contributor without it can still verify everything else. The summary lists
// what was skipped: CI will run it. `node scripts/setup-linters.mjs` installs the
// linters, at the versions pinned in linters.json.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runPnpm } from './run-pnpm.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const inCI = process.env.CI === 'true';
const inGitHub = process.env.GITHUB_ACTIONS === 'true';
const isWindows = process.platform === 'win32';

/** Runs an argv. No shell in between, except for pnpm on Windows. */
function run([command, ...args], options) {
  return command === 'pnpm'
    ? runPnpm(args, options)
    : spawnSync(command, args, options);
}

/** True when `command args…` can be spawned and exits 0. */
function probe(argv) {
  const r = run(argv, { stdio: 'ignore' });
  return !r.error && r.status === 0;
}

const python = isWindows ? 'python' : 'python3';

/**
 * Steps in CI order. `run` is argv. `needs` describes an external tool the step
 * cannot run without: `probe` is argv that exits 0 when it is installed (see
 * the header comment for what happens when it is not), and `hint` says how to get
 * it when setup-linters.mjs does not install it.
 */
const steps = [
  { name: 'install', run: ['pnpm', 'install', '--frozen-lockfile'] },
  {
    name: 'build-core',
    run: [
      'pnpm',
      '--filter',
      '@m-control/core',
      '--filter',
      '@m-control/contracts',
      'build',
    ],
  },
  { name: 'typecheck', run: ['pnpm', 'typecheck'] },
  { name: 'lint', run: ['pnpm', 'lint'] },
  { name: 'boundaries', run: ['pnpm', 'boundaries'] },
  { name: 'raw-values', run: ['pnpm', 'raw-values'] },
  { name: 'specs', run: ['pnpm', 'specs'] },
  {
    name: 'lint-python',
    run: [python, '-m', 'ruff', 'check', '.'],
    needs: { what: 'ruff', probe: [python, '-m', 'ruff', '--version'] },
  },
  {
    name: 'lint-powershell',
    run: [
      'pwsh',
      '-NoProfile',
      '-NonInteractive',
      '-File',
      'scripts/lint-powershell.ps1',
    ],
    needs: {
      what: 'pwsh with PSScriptAnalyzer',
      probe: [
        'pwsh',
        '-NoProfile',
        '-Command',
        'if (Get-Module -ListAvailable PSScriptAnalyzer) { exit 0 } else { exit 1 }',
      ],
    },
  },
  { name: 'test-unit', run: ['pnpm', 'test:unit'] },
  { name: 'test-integration', run: ['pnpm', 'test:integration'] },
  {
    name: 'look',
    run: ['pnpm', 'look'],
    needs: {
      what: 'Google Chrome',
      probe: ['node', 'scripts/look.mjs', '--probe'],
      hint: 'Install it from https://www.google.com/chrome/',
    },
  },
  { name: 'build', run: ['pnpm', 'build'] },
  { name: 'smoke', run: ['node', 'scripts/smoke.mjs'] },
  { name: 'smoke-install', run: ['node', 'scripts/smoke-install.mjs'] },
];

function parseArgs(argv) {
  const opts = {};
  for (const arg of argv) {
    // EXPERIMENT for B-115: --skip=<step> and --shard=<i>/<n> for test-integration.
    const shard = /^--shard=(\d+\/\d+)$/.exec(arg);
    if (shard) {
      opts.shard = shard[1];
      continue;
    }
    const m = /^--(from|only|skip)=(.+)$/.exec(arg);
    if (!m) {
      console.error(
        `verify: unknown argument '${arg}'. Use --from=<step> or --only=<step>.`
      );
      process.exit(2);
    }
    if (!steps.some((s) => s.name === m[2])) {
      console.error(
        `verify: unknown step '${m[2]}'. Steps: ${steps.map((s) => s.name).join(', ')}`
      );
      process.exit(2);
    }
    opts[m[1]] = m[2];
  }
  return opts;
}

function selectSteps({ from, only, skip, shard }) {
  const chosen = only
    ? steps.filter((s) => s.name === only)
    : from
      ? steps.slice(steps.findIndex((s) => s.name === from))
      : steps;
  return chosen
    .filter((s) => s.name !== skip)
    .map((s) =>
      shard && s.name === 'test-integration'
        ? { ...s, run: [...s.run, `--shard=${shard}`] }
        : s
    );
}

const opts = parseArgs(process.argv.slice(2));
const skipped = [];
const started = Date.now();

for (const step of selectSteps(opts)) {
  if (step.needs && !probe(step.needs.probe)) {
    const hint =
      step.needs.hint ?? 'Install it with: node scripts/setup-linters.mjs';
    if (inCI) {
      console.error(
        `verify: step '${step.name}' needs ${step.needs.what}, which is not installed. ${hint}`
      );
      process.exit(1);
    }
    console.warn(
      `\n!! verify: SKIPPING '${step.name}' — ${step.needs.what} is not installed (CI runs it). ${hint}`
    );
    skipped.push(step.name);
    continue;
  }

  const label = `${step.name}: ${step.run.join(' ')}`;
  console.log(inGitHub ? `::group::${label}` : `\n== ${label}`);
  const t0 = Date.now();
  const r = run(step.run, { cwd: repoRoot, stdio: 'inherit' });
  if (inGitHub) console.log('::endgroup::');

  if (r.status !== 0) {
    const how = r.error?.message ?? `exit ${r.status ?? r.signal}`;
    const msg = `step '${step.name}' failed (${how}).`;
    console.error(inGitHub ? `::error::verify: ${msg}` : `\nverify: ${msg}`);
    console.error(`Fix it, then resume with: pnpm verify --from=${step.name}`);
    process.exit(1);
  }
  console.log(
    `   ${step.name} ok (${((Date.now() - t0) / 1000).toFixed(1)} s)`
  );
}

const total = ((Date.now() - started) / 1000).toFixed(1);
if (skipped.length > 0) {
  console.warn(
    `\nverify: passed in ${total} s, but SKIPPED: ${skipped.join(', ')}. CI will run them.`
  );
} else {
  console.log(`\nverify: all steps passed in ${total} s`);
}
