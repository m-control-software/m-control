import { hubLogFile } from '@m-control/core';
import * as fs from 'fs';
import * as path from 'path';

/** Both files together stay below 10 MB. */
const MAX_BYTES = 5 * 1024 * 1024;

type Field = string | number | null | string[];

export interface Log {
  write(
    level: 'info' | 'warn' | 'error',
    event: string,
    fields?: Record<string, Field>
  ): void;
  /** The code of the error, when the log cannot be written. It looks for the file too. */
  fault(): string | null;
}

/**
 * What a log may have of an error: its kind, its code and where it was. Never the message,
 * which can quote what was sent, and `JSON.parse` does.
 */
export function describeFault(err: unknown): Record<string, Field> {
  if (!(err instanceof Error)) return { error: typeof err };
  const { message, stack = '' } = err;
  const code = (err as NodeJS.ErrnoException).code;
  // The message is part of the stack, and one with several lines can look like it.
  const from = stack.indexOf(message);
  const places =
    from < 0
      ? []
      : stack
          .slice(from + message.length)
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.startsWith('at '))
          .slice(0, 10);
  return {
    error: err.constructor.name,
    ...(typeof code === 'string' ? { code } : {}),
    at: places,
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

  /** Opens the file, or opens it again when it is not the one with this name any more. */
  const open = () => {
    if (handle !== undefined) {
      const there = fs.statSync(file, { bigint: true, throwIfNoEntry: false });
      if (there?.ino === fs.fstatSync(handle, { bigint: true }).ino) return;
      wasDeleted = true;
      fs.closeSync(handle);
      handle = undefined;
    }
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const flags = fs.constants.O_RDWR | fs.constants.O_CREAT;
    handle = fs.openSync(file, flags, 0o600);
    fault = null;
    // The hub before can have crashed in the middle of its last line.
    const content = fs.readFileSync(file);
    position = content.lastIndexOf('\n') + 1;
    isCut = position < content.length;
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
