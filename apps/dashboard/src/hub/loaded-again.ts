import { attempt } from './storage';

const KEY = 'm-control.loaded-again-for';
const INVALID = 'invalid:';

/** Why the page loads itself again: for the version of the hub, or for a message it cannot read. */
export const forVersion = (version: number) => String(version);
export const forInvalid = (pageVersion: number) => INVALID + pageVersion;

/**
 * What this tab has loaded itself again for, so that it does so once for each reason and not in a
 * loop. The storage of the session belongs to the tab and outlives a reload.
 */
export class LoadedAgain {
  constructor(private readonly from: Pick<Window, 'sessionStorage'>) {}

  /**
   * True: it is noted, and the page may load itself again. False: it did that already, or nobody
   * would know afterwards that it did.
   */
  note(reason: string): boolean {
    return (
      attempt(() => {
        const { sessionStorage } = this.from;
        if (sessionStorage.getItem(KEY) === reason) return false;
        sessionStorage.setItem(KEY, reason);
        return sessionStorage.getItem(KEY) === reason;
      }) ?? false
    );
  }

  /**
   * The page fits the hub, so the same version is a reason again if it ever comes back. A message
   * that cannot be read is not: it can come after a good start each time, and that would be a loop.
   */
  fits(): void {
    attempt(() => {
      const { sessionStorage } = this.from;
      if (!sessionStorage.getItem(KEY)?.startsWith(INVALID))
        sessionStorage.removeItem(KEY);
    });
  }
}
