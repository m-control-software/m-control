import type { Notice } from '@m-control/contracts';
import { z } from 'zod';
import { attempt, readJson } from './storage';

export const CLOSED_KEY = 'm-control.notices-closed';

type Kind = Notice['kind'];

/** Which notices the user has closed, and of which start of the hub they were. */
const Closed = z.object({ startedAt: z.string(), kinds: z.array(z.string()) });

/**
 * Closed counts in every tab of this browser and over a reload, for as long as that hub runs. The
 * same kind from a hub that was started later is news again.
 */
export class ClosedNotices {
  /** For a browser that keeps nothing. */
  private here: z.infer<typeof Closed> = { startedAt: '', kinds: [] };

  constructor(private readonly from: Pick<Window, 'localStorage'>) {}

  of(startedAt: string): string[] {
    const kept = readJson(() => this.from.localStorage, CLOSED_KEY, Closed);
    return [this.here, kept].flatMap((closed) =>
      closed?.startedAt === startedAt ? closed.kinds : []
    );
  }

  close(startedAt: string, kind: Kind): void {
    const kinds = [...new Set([...this.of(startedAt), kind])];
    this.here = { startedAt, kinds };
    attempt(() =>
      this.from.localStorage.setItem(CLOSED_KEY, JSON.stringify(this.here))
    );
  }
}
