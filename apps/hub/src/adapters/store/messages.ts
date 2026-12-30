import {
  type Installation,
  MControlError,
  previousVersion,
} from '@m-control/core';
import * as fs from 'fs';
import * as path from 'path';

/**
 * What a hub says that ends because of its store. `mctl hub start`, the installer and
 * `mctl rollback` show it. It names only a way on that exists.
 */

/** SQLite has a number for each fault. The last 8 bits are its kind. */
export function sqliteCode(err: unknown): number | undefined {
  const { errcode } = Object(err) as { errcode?: unknown };
  return typeof errcode === 'number' ? errcode : undefined;
}

export function reasonOf(err: unknown): string {
  const code = sqliteCode(err);
  const text = err instanceof Error ? err.message : String(err);
  return code === undefined ? text : `${text} (SQLite ${code})`;
}

const FULL = 'The disk is full. Make room on it.';
const FULL_BYTES = 1024 * 1024;

/** On a full disk, SQLite can also say only that reading or writing failed. */
function isDiskFull(err: unknown, file: string): boolean {
  if (((sqliteCode(err) ?? 0) & 0xff) === 13) return true;
  if (Object(err).code === 'ENOSPC') return true;
  try {
    const { bavail, bsize } = fs.statfsSync(path.dirname(file));
    return bavail * bsize < FULL_BYTES;
  } catch {
    // Then the reason itself has to be enough.
    return false;
  }
}

function hintFor(err: unknown, file: string): string {
  const kind = (sqliteCode(err) ?? 0) & 0xff;
  if (kind === 5 || kind === 6)
    return 'Another program has it open. Close that program.';
  if (isDiskFull(err, file)) return FULL;
  if (kind === 3 || kind === 8 || kind === 23)
    return 'Your account may not write there. Correct the rights of the file and of its folder.';
  if (kind === 22) return NOT_LOCAL;
  return 'Another program can have it, such as a virus scanner, your account may not write there, or the disk is full.';
}

const NOT_LOCAL =
  'The state folder has to be on a local disk. Correct M_CONTROL_STATE_DIR if you have set it.';

export const notLocal = (file: string) =>
  new MControlError(
    `The hub cannot use its store, ${file}, where it is. It was not changed.\n${NOT_LOCAL}\nThen run: mctl hub start`,
    'STORE_NOT_LOCAL'
  );

export const notAFile = (file: string, isFolder: boolean) =>
  new MControlError(
    `The hub cannot use its store: ${file} is ${isFolder ? 'a folder and not a file' : 'not a file'}.\n` +
      `The hub has not touched it, because it can hold anything. Give it another name or move it away.\nThen run: mctl hub start`,
    'STORE_NOT_A_FILE'
  );

export const cannotOpen = (file: string, err: unknown) =>
  new MControlError(
    `The hub cannot open its store, ${file}: ${reasonOf(err)}\n` +
      `It was not changed, and it can be a good one. ${hintFor(err, file)}\nThen run: mctl hub start`,
    'STORE_NOT_OPENED'
  );

export const cannotMake = (file: string, err: unknown) =>
  new MControlError(
    `The hub cannot make its store, ${file}: ${reasonOf(err)}\n${hintFor(err, file)}\nThen run: mctl hub start`,
    'STORE_NOT_MADE'
  );

export const cannotReplace = (file: string, err: unknown) =>
  new MControlError(
    `The store of the hub, ${file}, is damaged, and the hub cannot put an empty one in its place: ${reasonOf(err)}\n` +
      `The damaged file is kept. ${hintFor(err, file)}\nThen run: mctl hub start`,
    'STORE_NOT_REPLACED'
  );

/** The version that `mctl rollback` goes to from here, when it has a hub. */
function otherVersion({ kind, root }: Installation): string | undefined {
  if (kind !== 'installed') return undefined;
  let previous: string | undefined;
  try {
    previous = previousVersion(root);
  } catch {
    // Then nobody knows a way back, and `mctl` says what is wrong with that file.
  }
  if (previous === undefined) return undefined;
  const hub = path.join(path.dirname(root), previous, 'apps', 'hub');
  return fs.existsSync(hub) ? previous : undefined;
}

const text = (title: string, happened: string, ways: string[]) =>
  `${title}\n\nWhat happened: ${happened}\n\nWhat you can do:\n` +
  ways
    .map((way, index) => {
      const words = index === 0 ? way : `or ${way}`;
      return `  ${words[0].toUpperCase()}${words.slice(1)}`;
    })
    .join('\n');

export function cannotChange(
  copy: Installation,
  file: string,
  err: unknown
): MControlError {
  const other = otherVersion(copy);
  const ways = ['try it again:  mctl hub start'];
  if (other)
    ways.push(`go back to ${other}:  mctl rollback, then mctl hub start`);
  return new MControlError(
    text(
      `The hub of m-control ${copy.version} cannot change its store.`,
      `this version needs another layout of the store, and the change failed: ${reasonOf(err)}\n` +
        (isDiskFull(err, file) ? `${FULL}\n` : '') +
        'The store is as it was: nothing was changed, and nothing is lost.',
      ways
    ),
    'STORE_NOT_CHANGED'
  );
}

/** Who has changed the store. null: what it says is no version. */
export const nameOf = (version: string | null) =>
  version ? `m-control ${version}` : 'a newer version of m-control';

/** `backup`: a copy of the store that this hub can use, if there is one. */
export function tooNew(
  copy: Installation,
  file: string,
  changedBy: string | null,
  backup: string | undefined
): MControlError {
  const { version, kind } = copy;
  const ways: string[] = [];
  if (kind === 'checkout')
    ways.push(
      'go forward to the newer code again, build it, then: mctl hub start'
    );
  else if (changedBy && otherVersion(copy) === changedBy)
    ways.push(
      `go forward to ${changedBy} again:  mctl rollback, then mctl hub start`
    );
  if (backup)
    ways.push(
      `stay on ${version} with the store from before that change. Everything that the hub recorded since\n` +
        `  then is not in it. Rename ${file}\n  to another name, copy ${backup}\n` +
        `  to its place, then: mctl hub start`
    );
  if (kind === 'checkout')
    ways.push(
      `delete ${file}: it is only the store of a development hub. What it recorded is lost then`
    );
  if (ways.length === 0)
    ways.push(
      `install ${changedBy ? `${changedBy} or a newer version` : 'the newest version of m-control'}, then: mctl hub start`
    );
  return new MControlError(
    text(
      `The hub of m-control ${version} cannot use its store.`,
      `${nameOf(changedBy)} ran here before and changed the store in a way that this older\n` +
        'version does not understand. Nothing was changed now, and nothing is lost.',
      ways
    ),
    'STORE_TOO_NEW'
  );
}
