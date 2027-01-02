/** What is not done by then hangs. A read on a local disk takes some milliseconds. */
const FILES_MS = 500;
const LOOK_MS = 10;

const isFileOpen = () =>
  process.getActiveResourcesInfo().some((what) => what.startsWith('FSReq'));

/**
 * Ends this process. `process.exit` alone waits for every read and write of a file that is on its way, and
 * with one that hangs it never ends. Then the process is killed, and its exit code is not `code`. So whatever
 * has to be on the disk is written before this.
 */
export function endProcess(code: number, waitMs = FILES_MS): void {
  if (!isFileOpen()) process.exit(code);
  if (waitMs <= 0) process.kill(process.pid, 'SIGKILL');
  else setTimeout(() => endProcess(code, waitMs - LOOK_MS), LOOK_MS);
}
