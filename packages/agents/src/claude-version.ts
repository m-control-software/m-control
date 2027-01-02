import type { SessionFiles } from './claude-registry';

/** The first version that starts a command with `args` and without a shell, by its changelog. One from before runs `node` alone. */
export const HOOKS_NEED = '2.1.139';

const SESSION_FILE = /^([1-9]\d{0,9})\.json$/;
const LARGEST_BYTES = 64 * 1024;
const LIMIT_MS = 1_000;

/**
 * Whether every Claude Code that runs in a config folder now is older than that. Nothing is started to find out. false
 * also when nobody can tell. The session files hold credentials too, so the version is all that is taken from one.
 */
export async function isTooOld(
  files: SessionFiles,
  isThere: (pid: number) => boolean
): Promise<boolean> {
  let isOld = false;
  try {
    for (const name of (await files.names()) ?? []) {
      const [, pid] = SESSION_FILE.exec(name) ?? [];
      if (!pid || !isThere(Number(pid))) continue;
      const found = await files.look(name);
      if (!found || found.bytes > LARGEST_BYTES) continue;
      const text = await files.read(name, AbortSignal.timeout(LIMIT_MS));
      const version = /"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)/.exec(text ?? '');
      if (!version) continue;
      if (!isBefore(version.slice(1))) return false;
      isOld = true;
    }
  } catch {
    // It cannot tell, and the next hook does no harm in an old one.
    return false;
  }
  return isOld;
}

/** Whether a version comes before HOOKS_NEED. */
function isBefore(version: readonly string[]): boolean {
  const needed = HOOKS_NEED.split('.').map(Number);
  const i = needed.findIndex((part, at) => part !== Number(version[at]));
  return i >= 0 && Number(version[i]) < needed[i];
}
