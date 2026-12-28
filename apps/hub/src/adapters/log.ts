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
  /** The code of the last error, when the log could not be written. */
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
 * A log that cannot be written ends nothing. `mctl hub status` shows the fault.
 */
export function openLog(stateDir: string, maxBytes = MAX_BYTES): Log {
  const file = hubLogFile(stateDir);
  const older = path.join(path.dirname(file), 'hub.1.log');
  let handle: number | undefined;
  let position = 0;
  let fault: string | null = null;

  const attempt = (act: () => void): boolean => {
    try {
      act();
      return true;
    } catch (err) {
      fault = (err as NodeJS.ErrnoException).code ?? String(err);
      return false;
    }
  };
  const open = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const flags = fs.constants.O_RDWR | fs.constants.O_CREAT;
    handle = fs.openSync(file, flags, 0o600);
    position = fs.fstatSync(handle).size;
  };
  const append = (line: string) => {
    if (handle === undefined) open();
    const bytes = Buffer.from(line);
    for (let done = 0; done < bytes.length; ) {
      done += fs.writeSync(
        handle as number,
        bytes,
        done,
        bytes.length - done,
        position + done
      );
    }
    position += bytes.length;
  };
  const line = (level: string, event: string, fields: object) =>
    `${JSON.stringify({ time: new Date().toISOString(), level, event, ...fields })}\n`;

  return {
    fault: () => fault,
    write(level, event, fields = {}) {
      const text = line(level, event, fields);
      const worked = attempt(() => {
        if (handle === undefined) open();
        if (position > 0 && position + Buffer.byteLength(text) > maxBytes) {
          const copied = attempt(() => fs.copyFileSync(file, older));
          fs.ftruncateSync(handle as number, 0);
          position = 0;
          if (!copied) append(line('warn', 'log-lost', { code: fault }));
        }
        append(text);
      });
      if (worked) fault = null;
    },
  };
}
