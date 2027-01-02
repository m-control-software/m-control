// The steps of `pnpm verify`, and which of them a run does. Without side effects, so
// that a unit test can ask what the parts of a CI job do (test/agent-config.test.ts).

/** Its probe answers before anything is built. */
const CHROME = {
  what: 'Google Chrome',
  probe: ['node', 'scripts/look.mjs', '--probe'],
  hint: 'Install it from https://www.google.com/chrome/',
};

const python = process.platform === 'win32' ? 'python' : 'python3';

/**
 * Steps in CI order. `run` is argv. `needs` describes an external tool the step
 * cannot run without: `probe` is argv that exits 0 when it is installed (see
 * the header of verify.mjs for what happens when it is not), and `hint` says how to get
 * it when setup-linters.mjs does not install it.
 */
export const steps = [
  { name: 'install', run: ['pnpm', 'install', '--frozen-lockfile'] },
  {
    name: 'build-core',
    run: [
      'pnpm',
      '--filter',
      '@m-control/core',
      '--filter',
      '@m-control/contracts',
      '--filter',
      '@m-control/agents',
      'build',
    ],
  },
  { name: 'typecheck', run: ['pnpm', 'typecheck'] },
  { name: 'lint', run: ['pnpm', 'lint'] },
  { name: 'boundaries', run: ['pnpm', 'boundaries'] },
  { name: 'raw-values', run: ['pnpm', 'raw-values'] },
  { name: 'leaks', run: ['pnpm', 'leaks'] },
  { name: 'commits', run: ['pnpm', 'commits'] },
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
  { name: 'build', run: ['pnpm', 'build'] },
  // Behind the build: it looks at the built page too.
  {
    name: 'look',
    run: ['pnpm', 'look'],
    needs: CHROME,
  },
  { name: 'smoke', run: ['node', 'scripts/smoke.mjs'] },
  {
    name: 'smoke-page',
    run: ['node', 'scripts/smoke-page.mjs'],
    needs: CHROME,
  },
  { name: 'e2e', run: ['pnpm', 'e2e'], needs: CHROME },
  // Only on the Windows of CI: it types and taps on the real screen.
  { name: 'smoke-kiosk', run: ['node', 'scripts/smoke-kiosk.mjs'] },
  // The same: it clicks, and looks which window is in front.
  { name: 'smoke-front', run: ['node', 'scripts/smoke-front.mjs'] },
  { name: 'smoke-install', run: ['node', 'scripts/smoke-install.mjs'] },
];

/** The step that `--shard` divides: Vitest runs its files. */
const SHARDED = 'test-integration';

/**
 * What a run with these arguments does. `run` are its steps, and `leftOut` says in
 * words what it does not check. Throws an error for arguments that make no sense.
 */
export function plan(argv) {
  const only = [];
  const skip = [];
  let from = steps[0].name;
  let shard;

  for (const arg of argv) {
    const [, option, value] = /^--(from|only|skip|shard)=(.+)$/.exec(arg) ?? [];
    if (!option) {
      throw new Error(
        `unknown argument '${arg}'. Use --from=<step>, --only=<step>, --skip=<step> or --shard=<part>/<parts>.`
      );
    }
    if (option === 'shard') {
      const [, part, parts] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(value) ?? [];
      if (!part || Number(part) > Number(parts)) {
        throw new Error(
          `wrong shard '${value}'. The first of two is --shard=1/2, the last one --shard=2/2.`
        );
      }
      shard = value;
      continue;
    }
    if (!steps.some((s) => s.name === value)) {
      throw new Error(
        `unknown step '${value}'. Steps: ${steps.map((s) => s.name).join(', ')}`
      );
    }
    if (option === 'only') only.push(value);
    else if (option === 'skip') skip.push(value);
    else from = value;
  }

  const first = steps.findIndex((s) => s.name === from);
  const chosen = steps.filter(
    ({ name }, i) =>
      i >= first &&
      (only.length === 0 || only.includes(name)) &&
      !skip.includes(name)
  );
  if (chosen.length === 0) {
    throw new Error('these arguments leave no step to run.');
  }
  if (shard && !chosen.some((s) => s.name === SHARDED)) {
    throw new Error(
      `--shard divides '${SHARDED}', and this run does not have that step.`
    );
  }

  return {
    run: chosen.map((s) =>
      shard && s.name === SHARDED
        ? { ...s, run: [...s.run, `--shard=${shard}`] }
        : s
    ),
    leftOut: [
      ...steps.filter((s) => !chosen.includes(s)).map((s) => s.name),
      ...(shard ? [`the files of ${SHARDED} outside of shard ${shard}`] : []),
    ],
  };
}

/**
 * The last line of a run that passed. "all steps passed" is only there when that is
 * true: `skipped` are steps whose program is not installed.
 */
export function summary(seconds, leftOut, skipped) {
  const missing = [
    leftOut.length > 0 && `NOT CHECKED: ${leftOut.join(', ')}.`,
    skipped.length > 0 && `SKIPPED: ${skipped.join(', ')}. CI will run them.`,
  ].filter(Boolean);
  return missing.length === 0
    ? `verify: all steps passed in ${seconds} s`
    : `verify: passed in ${seconds} s, but ${missing.join(' ')}`;
}
