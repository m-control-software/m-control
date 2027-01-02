import { realpathSync } from 'fs';
import * as fs from 'fs/promises';
import * as path from 'path';
import type { SessionFiles } from '../claude-registry';

const isNotThere = (err: unknown) =>
  (err as NodeJS.ErrnoException).code === 'ENOENT';

/** What was asked of the system, or null when there is no such file. */
export const orNotThere = async <T>(asked: Promise<T>): Promise<T | null> => {
  try {
    return await asked;
  } catch (err) {
    if (isNotThere(err)) return null;
    throw err;
  }
};

/** The session files in a config folder of Claude Code. */
export function sessionFilesIn(configDir: string): SessionFiles {
  const folder = path.join(configDir, 'sessions');
  return {
    async names() {
      try {
        return await fs.readdir(folder);
      } catch (err) {
        if (!isNotThere(err)) throw err;
        // A link that leads to nothing says the same, and is something that is set up.
        for (const link of [configDir, folder])
          if ((await orNotThere(fs.lstat(link)))?.isSymbolicLink())
            await fs.stat(link);
        return null;
      }
    },
    async look(name) {
      const found = await orNotThere(fs.lstat(path.join(folder, name)));
      return found?.isFile() ? { bytes: found.size } : null;
    },
    read: (name, signal) =>
      orNotThere(
        fs.readFile(path.join(folder, name), { encoding: 'utf-8', signal })
      ),
  };
}

/** Where a path leads. One that leads nowhere is what it says. */
export const realPathOf = async (folder: string): Promise<string> =>
  (await orNotThere(fs.realpath(folder))) ?? path.resolve(folder);

/** A folder as it is called, and as the system calls it: the first can be a link or a short name. */
export function namesOf(folder: string): string[] {
  try {
    return [folder, realpathSync.native(folder)];
  } catch {
    // It is not there, so nothing runs in it.
    return [folder];
  }
}
