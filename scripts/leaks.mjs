// `pnpm leaks`: no file has a path with the folder of a user, a mail address or a token in
// it, and a recording of an agent holds only what its rules allow. This repository is
// public, and a push cannot be taken back.
//
//   node scripts/leaks.mjs [--root=<repo root>]
//
// Exit codes: 0 nothing found, 1 a finding, 2 the check could not run, which includes a
// run that saw no file.
//
// It reads every text file that git has or would add. What it looks for, what it cannot
// see and the exceptions are in scripts/leaks-rules.mjs. The output of CI is public too, so
// a finding shows only the first letter of what is secret.

import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXCEPTIONS, leaksIn } from './leaks-rules.mjs';

/** Only names of packages and their digests. */
const NOT_LOOKED_AT = new Set(['pnpm-lock.yaml']);

function cannotRun(message) {
  console.error(`leaks: ${message}`);
  process.exit(2);
}

/** The text of a file, or nothing when it is none. */
function textOf(path) {
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return undefined;
  const bytes = readFileSync(path);
  // Windows PowerShell 5.1 writes this with `>`.
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bytes.toString('utf16le');
  return bytes.includes(0) ? undefined : bytes.toString('utf8');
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
const used = new Set();
const names = new Set(git.stdout.split('\0').filter(Boolean));
for (const file of names) {
  if (NOT_LOOKED_AT.has(file)) continue;
  const text = textOf(join(root, file));
  if (text === undefined) continue;
  files++;
  for (const { line, what, shown, use } of leaksIn(
    file,
    text,
    undefined,
    used
  )) {
    count++;
    console.error(`✗ ${file}:${line}  ${what}: ${shown}`);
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
console.log(`leaks: ${files} files, nothing personal and no token found`);
