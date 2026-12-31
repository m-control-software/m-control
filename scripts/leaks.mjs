// `pnpm leaks`: no file has a path with the folder of a user, a mail address or a token in
// it, and a recording of an agent holds only what its rules allow. This repository is
// public, and a push cannot be taken back.
//
//   node scripts/leaks.mjs [--root=<repo root>]
//
// Exit codes: 0 nothing found, 1 a finding, 2 the check could not run, which includes a
// run that saw no file.
//
// It reads every file that git has or would add, but pictures and fonts, and every name. What it looks for, what it cannot
// see and the exceptions are in scripts/leaks-rules.mjs. The output of CI is public too, so
// a finding shows only the first letter of what is secret.

import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCEPTIONS, leaksIn } from './leaks-rules.mjs';

/** Pictures and fonts, and a list with only names of packages and their digests. */
const NOT_LOOKED_AT =
  /[.](?:png|jpe?g|gif|ico|webp|woff2?|[ot]tf)$|^pnpm-lock[.]yaml$/i;

function cannotRun(message) {
  console.error(`leaks: ${message}`);
  process.exit(2);
}

/**
 * The text of a file, or of a link where it leads to. Nothing when it is not there.
 * Without the NULs: a text in UTF-16 is then readable enough, also without its mark, which
 * is how Windows PowerShell 5.1 writes one with `>`.
 */
function textOf(path) {
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (stats?.isSymbolicLink()) return readlinkSync(path);
  if (!stats?.isFile()) return undefined;
  return readFileSync(path, 'utf8').replaceAll('\0', '');
}

let root = fileURLToPath(new URL('..', import.meta.url));
for (const arg of process.argv.slice(2)) {
  const m = /^--root=(.+)$/.exec(arg);
  if (!m) cannotRun(`unknown argument '${arg}'. Use --root=<repo root>.`);
  root = m[1];
}
const git = spawnSync(
  'git',
  ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
  { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
);
if (git.status !== 0) {
  cannotRun(`git ls-files failed: ${git.error?.message ?? git.stderr.trim()}`);
}

let files = 0;
let count = 0;
let notLookedAt = 0;
const used = new Set();
const names = new Set(git.stdout.split('\0').filter(Boolean));
for (const file of names) {
  const skip = NOT_LOOKED_AT.test(file);
  const text = skip ? '' : textOf(join(root, file));
  if (text === undefined) continue;
  if (skip) notLookedAt++;
  else files++;
  const { name, found } = leaksIn(file, text, undefined, used);
  for (const { line, what, shown, use } of found) {
    count++;
    console.error(`✗ ${name}:${line}  ${what}: ${shown}`);
    console.error(`    ${use}`);
  }
}
if (files === 0) cannotRun('found no file to look at.');
for (const e of EXCEPTIONS) {
  if (used.has(e) || !names.has(e.file)) continue;
  count++;
  console.error(`✗ ${e.file}  an exception that nothing needs any more`);
  console.error('    Remove it from EXCEPTIONS in scripts/leaks-rules.mjs.');
}
if (count > 0) {
  console.error(
    `\nleaks: ${count} ${count === 1 ? 'finding' : 'findings'}. When it is no secret and belongs to nobody, add an exception with its reason to EXCEPTIONS in scripts/leaks-rules.mjs.`
  );
  process.exit(1);
}
console.log(
  `leaks: ${files} files, nothing personal and no token found. Only the names of ${notLookedAt} more, which are pictures, fonts and pnpm-lock.yaml`
);
