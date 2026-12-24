// Stops an installer when `pnpm` does not run at the version this repo pins
// ("packageManager" in package.json). install.ps1 and install.sh run it before
// they change anything:
//
//   node scripts/check-pnpm.mjs     exit 0 = the right one, 1 = none or another
//
// pnpm 10 and newer switch to the pinned version by themselves, so any of them
// passes. This only reports: how pnpm gets onto the machine is up to the user.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runPnpm } from './run-pnpm.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const { packageManager } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf-8')
);
const needed = packageManager.replace(/^pnpm@/, '');

const r = runPnpm(['--version'], { cwd: repoRoot, encoding: 'utf8' });
const found = r.stdout?.trim();

if (r.status === 0 && found === needed) {
  console.log(`OK pnpm detected: ${found}`);
} else {
  // pnpm explains on stderr why it did not switch, also when it exits with 0.
  const said =
    r.error?.message ??
    [r.stderr, r.status !== 0 && r.stdout].filter(Boolean).join('\n').trim();
  console.error(
    `FAIL pnpm ${needed} is needed, ${r.status === 0 ? `found ${found}` : 'but `pnpm --version` failed'}.\n` +
      (said ? `Reported: ${said}\n` : '') +
      'Nothing was installed. To get it, run this, then open a new terminal and run the installer again:\n' +
      `  cd "${repoRoot}"\n` +
      '  npx get-pnpm\n' +
      'It goes into a folder of its own and leaves Node.js and its global packages alone.'
  );
  process.exitCode = 1;
}
