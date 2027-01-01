// Installs the non-npm linters `pnpm verify` uses, at the versions pinned in
// linters.json, so every machine and CI lint with the same rules.
//
//   node scripts/setup-linters.mjs
//
// ruff goes into the user site of the Python that runs the tools (python on
// Windows, python3 elsewhere) and runs as `python -m ruff`, so PATH does not
// matter. PSScriptAnalyzer is installed for the current user from the
// PowerShell Gallery via pwsh. Install-PSResource does that in a third of the time of
// Install-Module, and comes with PowerShell 7.4; an older one still gets the latter.
// Both trust the gallery for this one call and change no setting.

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
// TEMPORARY, reverted in the next commit: shows the real words of an outage in CI.
if (!process.env.PROBE) {
  for (const extra of [
    {
      HTTPS_PROXY: 'http://127.0.0.1:9',
      NO_PROXY: 'pypi.org,files.pythonhosted.org',
    },
    { PROBE_VERSION: '99.0.0' },
  ]) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
      env: { ...process.env, PROBE: '1', ...extra },
      stdio: 'inherit',
    });
    console.log(`PROBE ended with ${r.status}`);
  }
}
const versions = JSON.parse(
  readFileSync(new URL('../linters.json', import.meta.url), 'utf-8')
);
const python = process.platform === 'win32' ? 'python' : 'python3';

/** In seconds, before each further try. */
const PAUSES = [5, 15, 30];

/**
 * True when a request to the PowerShell Gallery failed with a 5xx, or was not answered. Install-PSResource
 * names the request then. A 4xx, such as a version that is not there, is the same the next time.
 */
const isOutage = (output) =>
  output.includes("Request sent: '") && !/: 4\d\d \(/.test(output);

/** With `mayRetry`, an outage is tried again. What the command says is read for that, and passed on at its end. */
function run(command, args, mayRetry = false) {
  console.log(`$ ${command} ${args.join(' ')}`);
  for (let tries = 1; ; tries++) {
    const r = spawnSync(command, args, {
      cwd: repoRoot,
      encoding: 'utf-8',
      stdio: mayRetry ? ['inherit', 'pipe', 'pipe'] : 'inherit',
    });
    process.stdout.write(r.stdout ?? '');
    process.stderr.write(r.stderr ?? '');
    if (!r.error && r.status === 0) return;
    const isDown = mayRetry && isOutage(`${r.stdout}${r.stderr}`);
    const pause = PAUSES[tries - 1];
    if (!isDown || pause === undefined) {
      console.error(
        `setup-linters: '${command}' failed${r.error ? `: ${r.error.message}` : ` (exit ${r.status})`}.` +
          (isDown
            ? ` The server failed or did not answer, ${tries} times. Run this again later.`
            : '')
      );
      process.exit(1);
    }
    console.error(
      `setup-linters: the server failed or did not answer. Try ${tries + 1} of ${PAUSES.length + 1} comes in ${pause} s.`
    );
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, pause * 1000);
  }
}

// pip tries again by itself when a server fails or does not answer.
run(python, [
  '-m',
  'pip',
  'install',
  '--user',
  '--disable-pip-version-check',
  `ruff==${versions.ruff}`,
]);
const analyzer = process.env.PROBE_VERSION ?? versions.PSScriptAnalyzer;
run(
  'pwsh',
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `$ErrorActionPreference = 'Stop'; ` +
      `if (Get-Module -ListAvailable PSScriptAnalyzer | Where-Object { $_.Version -eq '${analyzer}' }) { exit 0 } ` +
      `if (Get-Command Install-PSResource -ErrorAction Ignore) { ` +
      `Install-PSResource PSScriptAnalyzer -Version ${analyzer} -Scope CurrentUser -TrustRepository } ` +
      `else { Install-Module PSScriptAnalyzer -RequiredVersion ${analyzer} -Scope CurrentUser -Force }`,
  ],
  true
);
console.log(
  `setup-linters: ruff ${versions.ruff}, PSScriptAnalyzer ${analyzer} ready.`
);
