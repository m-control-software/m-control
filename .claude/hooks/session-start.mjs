// SessionStart hook (Claude Code). Registered in .claude/settings.json.
//
// Cloud sessions (Claude Code on the web) start from a fresh clone: without
// this, `pnpm typecheck` fails until someone remembers to install and build
// core, contracts and agents. Local sessions are left alone — a developer's checkout is already set
// up, and a hook must not reinstall dependencies on every start.
//
// The cloud image's default `node` can be older than .nvmrc, and pnpm then
// refuses to install. The image keeps other versions in /opt/node<major>, so
// this picks the one from .nvmrc, for its own commands and, through
// CLAUDE_ENV_FILE, for every later Bash command of the session. The optional
// argument replaces /opt in tests.
//
// The image's `pnpm` can be older than the pinned one (`packageManager` in
// package.json). From pnpm 10 on it downloads that version and hands over to it,
// here and in every later command, so nothing is installed for it.
//
// Whatever this prints on stdout is added to the session's context, so it
// stays to one line.

import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.CLAUDE_CODE_REMOTE !== 'true') process.exit(0);

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

const needed = Number(readFileSync(join(repoRoot, '.nvmrc'), 'utf-8'));
const found = Number(process.versions.node.split('.')[0]);
let nodeNote = '';
if (found < needed) {
  const bin = join(process.argv[2] ?? '/opt', `node${needed}`, 'bin');
  if (!existsSync(join(bin, 'node'))) {
    console.log(
      `m-control: nothing installed. Node ${needed} or newer is needed (.nvmrc), but \`node\` is ${process.version} and there is none in ${bin}.`
    );
    process.exit(0);
  }
  process.env.PATH = `${bin}${delimiter}${process.env.PATH}`;
  if (process.env.CLAUDE_ENV_FILE) {
    // Append: other hooks write to this file too.
    appendFileSync(process.env.CLAUDE_ENV_FILE, `export PATH="${bin}:$PATH"\n`);
    nodeNote = ` Node ${needed} from ${bin} is first in PATH.`;
  } else {
    nodeNote = ` Put ${bin} first in PATH in every command: \`node\` is ${process.version}, .nvmrc needs ${needed}.`;
  }
}

for (const args of [
  ['install', '--frozen-lockfile'],
  [
    '--filter',
    '@m-control/core',
    '--filter',
    '@m-control/contracts',
    '--filter',
    '@m-control/agents',
    'build',
  ],
]) {
  const r = spawnSync('pnpm', args, {
    cwd: repoRoot,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (r.status !== 0) {
    // Non-zero would not stop the session; say what broke instead.
    console.log(
      `m-control session setup failed at 'pnpm ${args.join(' ')}'.${nodeNote} Run it manually.`
    );
    process.exit(0);
  }
}
console.log(
  `m-control: dependencies installed and core, contracts and agents built.${nodeNote} \`pnpm verify\` is the bar before pushing.`
);
