// Runs pnpm from a script, on every platform. Same result as spawnSync().
//
// On Windows `pnpm` is an .exe (standalone) or a .cmd with a .ps1 next to it
// (npm, Corepack), and spawnSync finds only the .exe by itself. cmd.exe finds
// both. It gets one string: Node.js deprecates a list of arguments together
// with `shell`, because it joins them without quoting (DEP0190). So nothing
// that would need quotes is accepted here.

import { spawnSync } from 'node:child_process';

export function runPnpm(args, options = {}) {
  if (process.platform !== 'win32') return spawnSync('pnpm', args, options);

  const unsafe = args.find((arg) => !/^[\w@/.:=-]+$/.test(arg));
  if (unsafe !== undefined) {
    throw new Error(`run-pnpm: '${unsafe}' would need quotes in cmd.exe.`);
  }
  return spawnSync(['pnpm', ...args].join(' '), { ...options, shell: true });
}
