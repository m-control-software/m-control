import * as fs from 'fs/promises';
import { type Started, startedIn } from '../processes';

/** The largest number that Node takes for a PID. */
const LARGEST_PID = 2 ** 31 - 1;

/** Whether a process has this PID. Only the word of the system that none has it counts as no. */
export function isThere(pid: number): boolean {
  if (pid > LARGEST_PID) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    // EPERM: it is there, and belongs to somebody else.
    return (err as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/** The start times on Linux. One file after another, as every file here. */
export async function startedInProc(
  pids: readonly number[]
): Promise<ReadonlyMap<number, Started>> {
  const found = new Map<number, Started>();
  for (const pid of pids)
    try {
      found.set(
        pid,
        startedIn(await fs.readFile(`/proc/${pid}/stat`, 'utf-8'))
      );
    } catch {
      // It has ended, or is not ours to read. isThere() knows which.
    }
  return found;
}
