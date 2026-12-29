// `pnpm verify` — the one definition of "green". CI runs exactly this script,
// so a local pass means the same checks CI runs have passed.
//
//   pnpm verify                   every step, in CI order
//   pnpm verify --from=test-unit  resume at a step after fixing a failure
//   pnpm verify --only=lint       a single step
//   pnpm verify --skip=look       every step but one
//   pnpm verify --shard=1/2       the first half of the files of test-integration
//
// `--only` and `--skip` can be there more than once. CI divides the Windows job with
// them; test/agent-config.test.ts proves that its parts together leave nothing out.
// The steps are in verify-steps.mjs.
//
// A step that needs something from outside of npm (ruff, pwsh + PSScriptAnalyzer, or
// Google Chrome) is REQUIRED when CI=true and skipped with a loud warning otherwise,
// so a contributor without it can still verify everything else. The summary lists
// what was skipped: CI will run it. `node scripts/setup-linters.mjs` installs the
// linters, at the versions pinned in linters.json.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runPnpm } from './run-pnpm.mjs';
import { plan, summary } from './verify-steps.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const inCI = process.env.CI === 'true';
const inGitHub = process.env.GITHUB_ACTIONS === 'true';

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

/** The plan for the arguments, or the end of this run when they are wrong. */
function planOrExit(argv) {
  try {
    return plan(argv);
  } catch (err) {
    console.error(`verify: ${err.message}`);
    process.exit(2);
  }
}

const { run: chosen, leftOut } = planOrExit(process.argv.slice(2));
const skipped = [];
const started = Date.now();

for (const step of chosen) {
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
const last = `\n${summary(total, leftOut, skipped)}`;
if (skipped.length > 0) console.warn(last);
else console.log(last);
