import type { Process } from './facts';

/**
 * What the system says about the start of a process: a number as text, `ended` when it is over and
 * only still listed, and null when nobody could say.
 */
export type Started = string | null;

/** The processes of this machine. */
export interface Processes {
  isThere(pid: number): boolean;
  /**
   * When each of them started. One that is not in the answer is not known. It never waits for
   * long, and never throws.
   */
  started(pids: readonly number[]): Promise<ReadonlyMap<number, Started>>;
  /** It cannot say yet, and will soon. */
  isStarting(): boolean;
}

/** 2000 to 2100, in steps of 100 ns since 1601. */
const FILETIME_2000 = 125_911_584_000_000_000n;
const FILETIME_2100 = 157_469_184_000_000_000n;

/** Ticks since a boot, ms and the ticks of .NET are digits too, and far outside of these years. */
export function isFileTime(text: string): boolean {
  // An empty text is 0.
  const time = BigInt(text);
  return time >= FILETIME_2000 && time < FILETIME_2100;
}

/**
 * A PID alone names no process, because the system gives it to another one later. The two start
 * times are compared as text.
 */
export function processIs({
  isThere,
  started,
  inFile,
  platform,
}: {
  readonly isThere: boolean;
  readonly started: Started;
  readonly inFile: string | null;
  readonly platform: NodeJS.Platform;
}): Process {
  if (!isThere || started === 'ended') return 'gone';
  if (started === null || inFile === null) return 'unchecked';
  // Another kind of number says nothing. Taken for a start time, it would end every session.
  if (platform === 'win32' && !(isFileTime(started) && isFileTime(inFile)))
    return 'unchecked';
  return started === inFile ? 'running' : 'replaced';
}

/** The start time in a line of /proc/<pid>/stat. */
export function startedIn(line: string): Started {
  // The name of the program is in brackets, and can have any of these characters too.
  const [state, ...rest] = line.slice(line.lastIndexOf(') ') + 2).split(' ');
  if (state === 'Z' || state === 'X') return 'ended';
  const start = rest[18] ?? '';
  return /^\d+$/.test(start) ? start : null;
}
