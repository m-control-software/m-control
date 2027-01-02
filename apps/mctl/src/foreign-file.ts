import * as fs from 'fs';
import * as path from 'path';

/**
 * Changes a text file that belongs to another program: read, compare, back up, write, rename. It knows no agent and no
 * format. Such a file can hold credentials, so nothing here has a word of it or of its path in an answer, and a copy gets
 * the rights of the original.
 *
 * The file itself is only ever touched by one rename. So whatever ends this process, and whenever, the file is the old one
 * or the new one.
 */

/** Why a file is not read, or not changed. */
export type NotRead =
  | 'no-folder'
  /** A symbolic link, or one of several names of a file: a rename would cut it off from the others. */
  | 'link'
  | 'no-file'
  | 'too-large'
  | 'no-text'
  | 'unreadable';
export type NotWritten =
  | 'protected'
  | 'no-backup'
  | 'not-written'
  /** Somebody else has changed it after it was read. */
  | 'changed'
  | 'not-replaced'
  /** It was written, and right after that it was another one. */
  | 'not-kept';

/** A file as it was read. */
export interface ForeignFile {
  readonly file: string;
  /** null: there is none. */
  readonly text: string | null;
  readonly bytes: Buffer | null;
  readonly stat: fs.Stats | undefined;
}

export type Written =
  | {
      readonly is: 'written';
      /** The name of the copy from before. null: there was no file. */
      readonly backup: string | null;
      /** An old copy could not be taken away. */
      readonly isTooMany: boolean;
    }
  | {
      readonly is: NotWritten;
      /** The word of the system, such as ENOSPC. */
      readonly code?: string;
      /** When it was written all the same. */
      readonly backup?: string | null;
    };

const LARGEST_BYTES = 1024 * 1024;
const KEPT = 3;
/** What Windows answers while another program, such as a virus scanner, has a file open. */
const BUSY = new Set(['EPERM', 'EACCES', 'EBUSY']);
const BUSY_MS = 3_000;
/** A run of `mctl` takes seconds. An older unfinished file is from one that was ended. */
const LEFT_MS = 60_000;

const codeOf = (err: unknown) => (err as NodeJS.ErrnoException).code;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const lstat = (file: string) => fs.lstatSync(file, { throwIfNoEntry: false });

export function readForeign(file: string): ForeignFile | NotRead {
  try {
    const stat = lstat(file);
    if (stat === undefined) {
      const folder = fs.statSync(path.dirname(file), { throwIfNoEntry: false });
      return folder?.isDirectory()
        ? { file, text: null, bytes: null, stat }
        : 'no-folder';
    }
    if (stat.isSymbolicLink()) return 'link';
    if (!stat.isFile()) return 'no-file';
    if (stat.nlink > 1) return 'link';
    if (stat.size > LARGEST_BYTES) return 'too-large';
    const bytes = fs.readFileSync(file);
    const text = textOf(bytes);
    return text === null ? 'no-text' : { file, text, bytes, stat };
  } catch {
    return 'unreadable';
  }
}

/** null: it is not UTF-8, and would lose something. The mark at its start stays. */
function textOf(bytes: Buffer): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes
    );
  } catch {
    return null;
  }
}

/** Puts `text` in the place of a file that was just read. It throws nothing. */
export async function replaceForeign(
  was: ForeignFile,
  text: string
): Promise<Written> {
  const { file, bytes } = was;
  if (was.stat && !isWritable(file, was.stat)) return { is: 'protected' };

  const name = `${file}.m-control-${new Date().toISOString().replace(/[:.]/g, '-')}`;
  const [backup, unfinished] = [bytes && `${name}.bak`, `${name}.tmp`];
  const made: string[] = [];
  /** Only what this run has made. */
  const undo = (is: NotWritten, err?: unknown): Written => {
    made.forEach(removeIfPossible);
    return { is, ...(err === undefined ? {} : { code: codeOf(err) }) };
  };
  const write = (to: string, content: Buffer) => {
    const handle = fs.openSync(to, 'wx', 0o600);
    made.push(to);
    try {
      fs.writeFileSync(handle, content);
      if (was.stat) keepRights(handle, was.stat);
      // Before the rename: after a loss of power the new name must not lead to an empty file.
      fs.fsyncSync(handle);
    } finally {
      fs.closeSync(handle);
    }
  };

  if (backup && bytes)
    try {
      write(backup, bytes);
    } catch (err) {
      return undo('no-backup', err);
    }
  const content = Buffer.from(text, 'utf-8');
  try {
    write(unfinished, content);
  } catch (err) {
    return undo('not-written', err);
  }
  const end = Date.now() + BUSY_MS;
  for (;;) {
    try {
      // Each time again, and with nothing between it and the rename.
      if (!isAsItWas(was)) return undo('changed');
      fs.renameSync(unfinished, file);
      break;
    } catch (err) {
      if (!BUSY.has(codeOf(err) ?? '') || Date.now() > end)
        return undo('not-replaced', err);
      await pause(50);
    }
  }
  const named = backup && path.basename(backup);
  if (!isKept(file, content)) return { is: 'not-kept', backup: named };
  return { is: 'written', backup: named, isTooMany: !tidy(file, backup) };
}

/** A file that nobody may write to was set up that way. A rename would not ask. */
function isWritable(file: string, { mode }: fs.Stats): boolean {
  try {
    fs.accessSync(file, fs.constants.W_OK);
    return (mode & 0o222) !== 0;
  } catch (err) {
    // One that is gone has changed, which is for the next look.
    return codeOf(err) === 'ENOENT';
  }
}

/** On Windows a new file has the rights that its folder gives, and Node knows no others. */
function keepRights(handle: number, { uid, gid, mode }: fs.Stats): void {
  if (process.platform === 'win32') return;
  const own = fs.fstatSync(handle);
  if (own.uid !== uid || own.gid !== gid) fs.fchownSync(handle, uid, gid);
  fs.fchmodSync(handle, mode & 0o777);
}

function isAsItWas({ file, bytes, stat }: ForeignFile): boolean {
  const now = lstat(file);
  if (!now || !stat || !bytes) return now === stat;
  return now.isFile() && now.mode === stat.mode && isIn(file, bytes);
}

const isIn = (file: string, content: Buffer) =>
  fs.readFileSync(file).equals(content);

function isKept(file: string, content: Buffer): boolean {
  try {
    return isIn(file, content);
  } catch (err) {
    // A virus scanner looks at the new file. It is there.
    return BUSY.has(codeOf(err) ?? '');
  }
}

function removeIfPossible(file: string): boolean {
  try {
    fs.rmSync(file, { force: true });
    return true;
  } catch {
    // Somebody has it open. A later run takes it away.
    return false;
  }
}

/** Takes away old copies, and what a run has left that was ended. Only files with a name that is made here. */
function tidy(file: string, newest: string | null): boolean {
  const folder = path.dirname(file);
  const start = `${path.basename(file)}.m-control-`;
  const filesNamed = (ending: string) =>
    fs
      .readdirSync(folder)
      .filter(
        (name) =>
          name.startsWith(start) &&
          name.endsWith(ending) &&
          /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z$/.test(
            name.slice(start.length, -ending.length)
          )
      )
      .sort()
      .map((name) => path.join(folder, name))
      .filter((name) => lstat(name)?.isFile());
  try {
    // The newest one is kept by what it is: the clock can have been set back.
    const old = filesNamed('.bak').filter((name) => name !== newest);
    const left = filesNamed('.tmp').filter(
      (name) => Date.now() - (lstat(name)?.mtimeMs ?? Infinity) > LEFT_MS
    );
    const surplus = old.slice(0, Math.max(0, old.length - (KEPT - 1)));
    return [...surplus, ...left].map(removeIfPossible).every(Boolean);
  } catch {
    // The file is changed, and the copies are there.
    return false;
  }
}
