import * as path from 'path';

/**
 * Resolve every root to an absolute path and drop the ones that repeat an
 * earlier one. The first spelling and the order are kept.
 *
 * Slash style, a trailing slash and `.` segments never matter: resolving
 * removes them. Case is ignored on Windows only. Links are not followed, so a
 * junction and its target stay two roots.
 *
 * Internal: `resolveToolsRoots` is the public way in.
 *
 * @param platform  Whose path rules apply. Tests pass it to check Windows
 *                  paths on any machine.
 */
export function uniqueRoots(
  roots: string[],
  platform: NodeJS.Platform = process.platform
): string[] {
  const isWindows = platform === 'win32';
  const { resolve } = isWindows ? path.win32 : path.posix;

  const unique = new Map<string, string>();
  for (const root of roots) {
    const resolved = resolve(root);
    const key = isWindows ? resolved.toLowerCase() : resolved;
    if (!unique.has(key)) unique.set(key, resolved);
  }
  return [...unique.values()];
}
