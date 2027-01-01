// `pnpm openspec …`: OpenSpec, kept inside the repo and off the network. Use it
// wherever an instruction or a skill says `openspec …`.
//
// By itself OpenSpec sends telemetry, asks npm for a newer version, and writes
// to the user's home: a list of projects, a config, and in a terminal even the
// fact that it has shown a tip. It can be told so only through the environment
// or that same config, so every run gets a throwaway home. That also makes the
// result of `update` the same on every machine. What needs a home that stays
// (stores, worksets, shell completions) does not work here.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(
  new URL(
    '../node_modules/@fission-ai/openspec/bin/openspec.js',
    import.meta.url
  )
);

const home = mkdtempSync(join(tmpdir(), 'mctl-openspec-home-'));
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  // Telemetry, and with it the check for a newer version.
  OPENSPEC_TELEMETRY: '0',
  // The tip about completions, which would come back with every new home.
  OPENSPEC_NO_COMPLETIONS: '1',
};
// Each of these would win over the home. Windows ignores the case of a name.
const ELSEWHERE = /^(XDG_(CONFIG|DATA|STATE)_HOME|(LOCAL)?APPDATA)$/i;
for (const name of Object.keys(env)) {
  if (ELSEWHERE.test(name)) delete env[name];
}

try {
  const r = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
    env,
    stdio: 'inherit',
  });
  if (r.error) console.error(`openspec: ${r.error.message}`);
  process.exitCode = r.status ?? 1;
} finally {
  rmSync(home, { recursive: true, force: true, maxRetries: 5 });
}
