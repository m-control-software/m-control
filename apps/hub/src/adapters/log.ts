import { MControlError, findRoot, hubLogFile } from '@m-control/core';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { fileURLToPath } from 'url';

/** Both files together stay below 10 MB. */
const MAX_BYTES = 5 * 1024 * 1024;

type Field = string | number | boolean | null | string[];

export interface Log {
  write(
    level: 'info' | 'warn' | 'error',
    event: string,
    fields?: Record<string, Field>
  ): void;
  /** The code of the error, when the log cannot be written. It looks for the file too. */
  fault(): string | null;
}

/** A property of an error, which can also be a getter that throws. */
function read(err: object, key: string): unknown {
  try {
    return (err as Record<string, unknown>)[key];
  } catch {
    return undefined;
  }
}

/** The folder of the hub, whose files a stack may name. */
const root = findRoot('hub', __dirname);
const own = root === null ? undefined : path.join(root, 'apps', 'hub');

/**
 * `src/hub.ts:12:3` for a line of a stack, or undefined for what is no place that we know. A
 * line can be as long as a body, so nothing here looks at one more than once.
 */
export function placeOf(line: string, folder = own): string | undefined {
  let place = line.trim();
  if (!place.startsWith('at ')) return undefined;
  // `at name (place)`, `at place` or `at async place`.
  place = place.endsWith(')')
    ? place.slice(place.indexOf(' (') + 2, -1)
    : place.slice(3).replace(/^async /, '');
  // Numbers of any length could be data too.
  const position = /:(\d{1,7}):(\d{1,7})$/.exec(place.slice(-16));
  if (!position) return undefined;
  const where = place.slice(0, -position[0].length);
  if (/^node:[a-z0-9_/]+$/.test(where)) return place;
  if (folder === undefined) return undefined;
  let file = where;
  if (where.startsWith('file:')) {
    try {
      file = fileURLToPath(where);
    } catch {
      return undefined;
    }
  }
  if (!path.isAbsolute(file) || !fs.existsSync(file)) return undefined;
  const inside = path.relative(folder, file);
  if (inside.startsWith('..') || path.isAbsolute(inside)) return undefined;
  return inside.replaceAll('\\', '/') + position[0];
}

/**
 * What a log may have of an error: its kind, its code and where it was. Every part of an
 * error can hold what was sent, not only its message. So nothing is taken over as it is, and
 * what does not look as it should is left out: the name of the function in a stack, too.
 */
export function describeFault(err: unknown): Record<string, Field> {
  if (!(err instanceof Error)) return { error: typeof err };
  const kind = read(Object(read(err, 'constructor')), 'name');
  const code = read(err, 'code');
  const stack = read(err, 'stack');
  // SQLite has one code for all its errors, and a number that says which.
  const number = code === 'ERR_SQLITE_ERROR' ? read(err, 'errcode') : undefined;
  // ENOENT and such, those of Node, and our own.
  const isCode =
    typeof code === 'string' &&
    (Object.hasOwn(os.constants.errno, code) ||
      /^ERR_[A-Z0-9_]{1,40}$/.test(code) ||
      err instanceof MControlError);
  return {
    error:
      typeof kind === 'string' && /^[A-Za-z]\w{0,39}$/.test(kind)
        ? kind
        : 'Error',
    ...(isCode ? { code } : {}),
    ...(typeof number === 'number' ? { sqlite: number } : {}),
    at: (typeof stack === 'string' ? stack.split('\n') : [])
      .map((line) => placeOf(line))
      .filter((place) => place !== undefined)
      .slice(0, 10),
  };
}

/**
 * JSON lines in `logs/hub.log`. At the limit, the content is copied to `hub.1.log` and the
 * file is cut to nothing. It is never renamed: Windows refuses that while another program
 * has the file open. Only the hub that holds the lock writes it, so it keeps the position
 * itself. It is not opened for appending, because Windows does not cut such a file.
 *
 * Every line stays whole: what a full disk or a crash has cut off goes, before the next line
 * is written. A file that somebody deletes is made again.
 *
 * A log that cannot be written ends nothing. `mctl hub status` shows the fault.
 */
export function openLog(stateDir: string, maxBytes = MAX_BYTES): Log {
  const file = hubLogFile(stateDir);
  const older = path.join(path.dirname(file), 'hub.1.log');
  let handle: number | undefined;
  let position = 0;
  /** Something of a line that did not fit can be behind `position`. */
  let isCut = false;
  let wasDeleted = false;
  let fault: string | null = null;

  const attempt = (act: () => void): boolean => {
    try {
      act();
      return true;
    } catch (err) {
      fault = (err as NodeJS.ErrnoException).code ?? 'unknown';
      return false;
    }
  };
  const cut = (at: number) => {
    fs.ftruncateSync(handle as number, at);
    position = at;
    isCut = false;
  };
  const append = (text: string) => {
    if (isCut) cut(position);
    const bytes = Buffer.from(text);
    isCut = true;
    for (let done = 0; done < bytes.length; ) {
      done += fs.writeSync(
        handle as number,
        bytes,
        done,
        bytes.length - done,
        position + done
      );
    }
    isCut = false;
    position += bytes.length;
    fault = null;
  };
  const line = (level: string, event: string, fields: object) =>
    `${JSON.stringify({ time: new Date().toISOString(), level, event, ...fields })}\n`;

  /** The end of the last whole line. A hub can have crashed in the middle of the next one. */
  const findEnd = () => {
    const content = fs.readFileSync(file);
    position = content.lastIndexOf('\n') + 1;
    isCut = position < content.length;
  };

  /** Opens the file, or opens it again when it is not the one with this name any more. */
  const open = () => {
    if (handle !== undefined) {
      const there = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
      const { ino, size } = fs.fstatSync(handle, { bigint: true });
      if (there?.ino === ino) {
        // Somebody has emptied it. Behind its end, a line would begin with zeros.
        if (size < position) findEnd();
        return;
      }
      wasDeleted = true;
      fs.closeSync(handle);
      handle = undefined;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const flags = fs.constants.O_RDWR | fs.constants.O_CREAT;
    handle = fs.openSync(file, flags, 0o600);
    fault = null;
    findEnd();
    if (wasDeleted) append(line('warn', 'log-gone', {}));
    wasDeleted = false;
  };

  /** A copy that a full disk has cut. An older part that is whole stays. */
  const removeCutOlder = () => {
    if (!fs.statSync(older, { throwIfNoEntry: false })?.isFile()) return;
    if (!fs.readFileSync(older).toString('utf-8').endsWith('\n')) {
      fs.rmSync(older);
    }
  };

  return {
    fault() {
      attempt(open);
      return fault;
    },
    write(level, event, fields = {}) {
      const text = line(level, event, fields);
      const worked = attempt(() => {
        open();
        if (position > 0 && position + Buffer.byteLength(text) > maxBytes) {
          const copied = attempt(() => fs.copyFileSync(file, older));
          const code = fault;
          cut(0);
          if (!copied) {
            attempt(removeCutOlder);
            append(line('warn', 'log-lost', { code }));
          }
        }
        append(text);
      });
      // Now, because nobody knows whether there is a next line.
      if (!worked && isCut && handle !== undefined) {
        const why = fault;
        attempt(() => cut(position));
        fault = why;
      }
    },
  };
}
