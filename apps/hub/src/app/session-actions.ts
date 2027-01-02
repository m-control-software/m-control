import type { SessionProcess, Shown, Windows } from '@m-control/agents';
import type { Device, SessionActed, SessionAction } from '@m-control/contracts';
import { mayActOn } from '../domain/view';
import { type WhoHasIt, itsSession } from './its-session';

/** Where a session runs, as far as its source knows. Neither throws. */
export interface Places {
  /** null: nobody can say for sure. */
  processOf(id: string): SessionProcess | null;
  /** Read anew each time. null: nobody knows it. */
  folderOf(id: string): Promise<string | null>;
}

/** For the log of the hub: words from lists and numbers, and never a folder, a title or the id of a session. */
export interface ActedOnSession extends Pick<
  SessionActed,
  'outcome' | 'program'
> {
  readonly what: 'session-window' | 'session-folder';
  readonly pid: number | null;
  readonly ms: number;
}

export interface SessionActionsOptions extends WhoHasIt {
  /** A demo has none of both: it starts nothing, and looks at no process. */
  readonly places: Places | 'demo';
  /** null: there is no way on this system. */
  readonly windows: Windows | null;
  elapsed(): number;
  onActed(what: ActedOnSession): void;
}

const nothing = (outcome: SessionActed['outcome']) => ({
  outcome,
  program: null,
});

/**
 * The two things that a page can have this hub start: the window of a session in front, and its folder in the file
 * manager. The page names a session. What is started, and with what, is decided here and in the helper.
 *
 * The folder goes from the session file through here to the helper, and is kept nowhere. What comes back is two
 * words, because what an action answers is kept for a day.
 */
export class SessionActions {
  /** One for the whole hub: two windows cannot both be in front. */
  private isBusy = false;

  constructor(private readonly given: SessionActionsOptions) {}

  showWindow(device: Device | null, asked: SessionAction) {
    return this.act(
      'session-window',
      device,
      asked,
      async (windows, process) =>
        process ? windows.show(process) : nothing('not-found')
    );
  }

  openFolder(device: Device | null, asked: SessionAction) {
    return this.act(
      'session-folder',
      device,
      asked,
      async (windows, process, { folderOf }) => {
        const folder = process && (await folderOf(asked.session));
        // That was a wait, so who it is for is asked again before anything starts.
        this.refuseOthers(device, asked.session);
        return folder === null
          ? nothing('no-folder')
          : windows.openFolder(folder);
      }
    );
  }

  private async act(
    what: ActedOnSession['what'],
    device: Device | null,
    { session: id }: SessionAction,
    start: (
      windows: Windows,
      process: SessionProcess | null,
      places: Places
    ) => Promise<Shown | ReturnType<typeof nothing>>
  ): Promise<SessionActed> {
    const { places, windows, devices, elapsed, onActed } = this.given;
    const { status } = this.refuseOthers(device, id);
    const began = elapsed();
    let pid: number | null = null;
    const run = async () => {
      if (places === 'demo') return nothing('demo');
      if (status === 'ended') return nothing('ended');
      if (windows === null) return nothing('not-here');
      if (this.isBusy) return nothing('busy');
      this.isBusy = true;
      try {
        const process = places.processOf(id);
        pid = process?.pid ?? null;
        return await start(windows, process, places);
      } finally {
        this.isBusy = false;
      }
    };
    const { outcome, program } = await run();
    onActed({ what, outcome, program, pid, ms: Math.round(elapsed() - began) });
    return { hubId: devices.hubId, id, outcome, program };
  }

  private refuseOthers(device: Device | null, id: string) {
    return itsSession(this.given, device, id, mayActOn);
  }
}
