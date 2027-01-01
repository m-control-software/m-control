// `pnpm specs`: every spec and every open change in openspec/ is valid. This is
// `openspec validate --all --strict`, which also passes when it finds nothing.
// Here, no spec is a failure.

import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function fail(message) {
  console.error(`specs: ${message}`);
  process.exit(1);
}

const started = Date.now();
const openspec = fileURLToPath(new URL('openspec.mjs', import.meta.url));
const r = spawnSync(
  process.execPath,
  [openspec, 'validate', '--all', '--strict', '--json'],
  { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
);

let report;
try {
  report = JSON.parse(r.stdout);
} catch {
  fail(`openspec did not answer with JSON (exit ${r.status}):\n${r.stdout}`);
}
if (!Array.isArray(report.items)) {
  fail(`openspec could not validate:\n${JSON.stringify(report, null, 2)}`);
}

const invalid = report.items.filter((item) => !item.valid);
for (const { type, id, issues } of invalid) {
  console.error(`✗ ${type}/${id}`);
  for (const { level, path, message } of issues) {
    console.error(`    ${level} ${path}: ${message}`);
  }
}
const specs = report.items.filter((item) => item.type === 'spec').length;
const changes = report.items.length - specs;
if (specs === 0) fail('found no spec in openspec/specs/.');
if (invalid.length > 0 || r.status !== 0) {
  fail(`${invalid.length} of ${report.items.length} not valid.`);
}
console.log(
  `specs: ${specs} specs and ${changes} open changes are valid. ` +
    `Took ${((Date.now() - started) / 1000).toFixed(1)} s.`
);
