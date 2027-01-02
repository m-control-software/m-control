import { MControlError } from '@m-control/core';
import type { Clock } from './sources';

/** A file on a local disk answers within some milliseconds. */
const LIMIT_MS = 1000;
/** Node has four threads for files, and the whole hub shares them. */
const MOST = 2;

/**
 * Waits for a file, and not for ever. A read that hangs cannot be taken back, and keeps a thread until it
 * returns. So what hangs is not asked a second time meanwhile, and while two hang nothing else is opened.
 * All profiles of a hub share one of these.
 */
export class Patience {
  private readonly hanging = new Set<string>();

  constructor(private readonly clock: Clock) {}

  /** It throws when there is no answer in time. `what` names the file, and is in no error. */
  async wait<T>(what: string, ask: () => Promise<T>): Promise<T> {
    if (this.hanging.has(what) || this.hanging.size >= MOST) throw hangs();
    let cancel = () => {};
    const limit = new Promise<never>((_, reject) => {
      cancel = this.clock.after(LIMIT_MS, () => {
        this.hanging.add(what);
        reject(hangs());
      });
    });
    const answer = ask().finally(() => {
      cancel();
      this.hanging.delete(what);
    });
    return Promise.race([answer, limit]);
  }
}

const hangs = () =>
  new MControlError(
    'A file has not answered within a second, or two others hang. Look whether its disk answers.',
    'AGENT_FILE_HANGS'
  );
