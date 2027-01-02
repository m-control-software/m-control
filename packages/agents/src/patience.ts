import { MControlError } from '@m-control/core';
import type { LogFiles } from './claude-logs';
import type { SessionFiles } from './claude-registry';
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

  /** The files of one profile. Its list has only the limit of the whole read: nothing can be shown without it. */
  filesOf(profile: string, files: SessionFiles): SessionFiles {
    const key = (name: string) => `${profile} ${name}`;
    return {
      names: () => files.names(),
      look: (name) => this.wait(key(name), () => files.look(name)),
      read: (name, signal) =>
        this.wait(key(name), () => files.read(name, signal)),
    };
  }

  logsOf(profile: string, logs: LogFiles): LogFiles {
    const key = (...names: string[]) => [profile, 'log', ...names].join(' ');
    return {
      folders: () => this.wait(key(), () => logs.folders()),
      look: (folder, name) =>
        this.wait(key(folder, name), () => logs.look(folder, name)),
      readEnd: (folder, name, bytes) =>
        this.wait(key(folder, name), () => logs.readEnd(folder, name, bytes)),
    };
  }
}

const hangs = () =>
  new MControlError(
    'A file has not answered within a second, or two others hang. Look whether its disk answers.',
    'AGENT_FILE_HANGS'
  );
