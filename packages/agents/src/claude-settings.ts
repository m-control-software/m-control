import * as path from 'path';
import { ConfigError } from '@m-control/core';

type Env = Readonly<Record<string, string | undefined>>;

/**
 * Where a config folder was found. `config`: an entry of the user config names it. `network`: it is on
 * another computer, so it is not read.
 */
export type FolderFrom = 'variable' | 'home' | 'config' | 'network';

/** The one config folder of Claude Code that is read while the user config names none. */
export function configDirOf(
  env: Env,
  home: string,
  platform: NodeJS.Platform
): { readonly dir: string; readonly from: FolderFrom } {
  const { resolve } = platform === 'win32' ? path.win32 : path.posix;
  const named = env['CLAUDE_CONFIG_DIR'];
  const dir = resolve(named || home, named ? '' : '.claude');
  // A share that does not answer would hold a thread of Node, which has four for all files.
  if (dir.startsWith('\\\\')) return { dir, from: 'network' };
  return { dir, from: named ? 'variable' : 'home' };
}

/**
 * Whether the variable names a folder that is not read, because the config has a list and it is not in there.
 * Claude Code writes its sessions there, and nobody sees them. `realPathOf` says where a path leads.
 */
export async function isLeftOut(
  profiles: readonly { readonly dir: string }[] | null,
  env: Env,
  { home, platform }: { home: string; platform: NodeJS.Platform },
  realPathOf: (dir: string) => Promise<string>
): Promise<boolean> {
  if (profiles === null || !env['CLAUDE_CONFIG_DIR']) return false;
  const { dir, from } = configDirOf(env, home, platform);
  // Nothing may look at it, and no entry can name it.
  if (from === 'network') return true;
  const spelled = async (folder: string) => {
    const real = await realPathOf(folder);
    return platform === 'win32' ? real.toLowerCase() : real;
  };
  const named = await spelled(dir);
  for (const profile of profiles)
    if ((await spelled(profile.dir)) === named) return false;
  return true;
}

const START_TIMES = 'M_CONTROL_START_TIMES';

/** For a computer where a PowerShell without a window could raise an alert. */
export function areStartTimesOff(env: Env): boolean {
  const value = env[START_TIMES];
  if (!value) return false;
  if (value === 'off') return true;
  // Not the value: nobody knows what it is.
  throw new ConfigError(
    `${START_TIMES} takes only the value "off", and it has another one. Set it to "off" to run without the start times of processes, or unset it.`
  );
}
