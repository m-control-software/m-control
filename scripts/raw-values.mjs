// `pnpm raw-values`: components take their colours, text sizes, weights, fonts,
// spacing, radii, line widths and durations from packages/tokens, and write none of
// them down themselves.
//
//   node scripts/raw-values.mjs [--root=<repo root>]
//
// Exit codes: 0 nothing found, 1 a raw value, 2 the check could not run, which
// includes a run that saw no file.
//
// It reads CSS and SCSS, HTML (also Angular templates, with their bindings), and
// TypeScript and JavaScript: inline templates and styles, JSX, `element.style`, and
// any other string that is a colour. The rules are in scripts/raw-values-rules.mjs.
//
// It looks at every app except the hub and mctl, and at the specimen page of
// `pnpm look`, whose CSS shows that the tokens are enough to write a screen.
//
// A line with a good reason says so in a comment, on the same line or on the one
// above: `tokens-ok: <the reason>`.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rawValues, READERS } from './raw-values-rules.mjs';

const LOOKED_AT = /^(apps\/(?!(hub|mctl)\/)[^/]+|scripts\/look)\//;
/** Tests and demo servers may write down what they like. */
const NOT_LOOKED_AT = /^apps\/[^/]+\/(test|e2e|node_modules|dist)\//;

function cannotRun(message) {
  console.error(`raw-values: ${message}`);
  process.exit(2);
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
const files = [...new Set(git.stdout.split('\0'))].filter(
  (f) =>
    LOOKED_AT.test(f) &&
    !NOT_LOOKED_AT.test(f) &&
    extname(f) in READERS &&
    existsSync(join(root, f))
);
if (files.length === 0) {
  cannotRun('found no file to look at. Its list is LOOKED_AT in this script.');
}
let count = 0;
for (const file of files) {
  for (const v of rawValues(file, readFileSync(join(root, file), 'utf-8'))) {
    count++;
    console.error(`✗ ${file}:${v.line}:${v.column}  ${v.property}: ${v.value}`);
    console.error(`    Use ${v.use}.`);
  }
}
if (count > 0) {
  console.error(
    `\nraw-values: ${count} raw ${count === 1 ? 'value' : 'values'}. The tokens are in packages/tokens. If one is missing, add it there.`
  );
  process.exit(1);
}
console.log(`raw-values: ${files.length} files, every value is a token`);
