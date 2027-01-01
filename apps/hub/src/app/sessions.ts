import type { Clock, ObservedSession, Sources } from '@m-control/agents';
import type { Board } from './board';

/** How long a new reading time alone waits. Twenty sessions are 4 messages a second then. */
const READ_AT_MS = 5000;
/** How long a session that has ended is shown. */
const ENDED_MS = 5 * 60_000;
/** A session gets old, and one that has ended is over for good, without a read. */
const LOOK_MS = 1000;

export interface ShownSessionsOptions {
  readonly sources: Pick<Sources, 'sessions' | 'dismiss'>;
  readonly board: Pick<Board, 'putSession' | 'removeSession'>;
  readonly clock: Clock;
  /** The contract refuses this session. Told once for each. */
  onNotShown(pid: number | null, error: unknown): void;
}

/** What the clients were told of one session. */
interface Told {
  readonly hubId: string;
  /** Without the time of its reading. */
  what: string;
  readAt: string;
  at: number;
  /** It never showed anything but that it starts. */
  onlyStarted: boolean;
  endedAt: { readonly wall: number; readonly elapsed: number } | null;
  isRefused: boolean;
}

/** Brings the sessions of the sources onto the board, and takes them off again. */
export class ShownSessions {
  /** By id. Only what is here is taken off the board: others put sessions there too. */
  private readonly told = new Map<string, Told>();
  private cancelNext = () => {};
  private isStopped = false;

  constructor(private readonly given: ShownSessionsOptions) {}

  start(): void {
    this.cancelNext = this.given.clock.after(LOOK_MS, () => {
      this.start();
      this.update();
    });
  }

  stop(): void {
    this.isStopped = true;
    this.cancelNext();
  }

  /** After every read, and once a second. */
  update(): void {
    if (this.isStopped) return;
    const { sources } = this.given;
    const sessions = sources.sessions();
    for (const session of sessions) this.show(session);
    // The sources can have found out that it was another one.
    const ids = new Set(sessions.map(({ id }) => id));
    for (const [id, { hubId }] of this.told)
      if (!ids.has(id)) this.takeOff(hubId, id);
  }

  private show(session: ObservedSession): void {
    const { clock, sources } = this.given;
    const { hubId, id, status, lastStatus } = session;
    const told = this.told.get(id);
    if (status !== 'ended') {
      const was = status === 'stale' ? lastStatus : status;
      const onlyStarted = (told?.onlyStarted ?? true) && was === 'starting';
      return this.tell(session, { onlyStarted, endedAt: null });
    }
    const now = { wall: clock.wall(), elapsed: clock.elapsed() };
    const endedAt = told?.endedAt ?? now;
    // The first of the clocks counts: one can be set back, and the other one can stand still.
    const isOver =
      now.wall - endedAt.wall >= ENDED_MS ||
      now.elapsed - endedAt.elapsed >= ENDED_MS;
    // The desktop app writes a file for some seconds at every start, for a session that never comes.
    if (!isOver && !told?.onlyStarted)
      return this.tell(session, { onlyStarted: false, endedAt });
    sources.dismiss(id);
    this.takeOff(hubId, id);
  }

  private tell(
    session: ObservedSession,
    more: Pick<Told, 'onlyStarted' | 'endedAt'>
  ): void {
    const { board, clock, onNotShown } = this.given;
    const { hubId, id, readAt, pid, ...rest } = session;
    const what = JSON.stringify(rest);
    const told = this.told.get(id);
    const at = clock.elapsed();
    const isNew =
      told?.what !== what ||
      (told.readAt !== readAt && at - told.at >= READ_AT_MS);
    if (told) Object.assign(told, more);
    if (!isNew) return;

    let isRefused = false;
    try {
      board.putSession({ ...session, sensitivity: null });
    } catch (error) {
      isRefused = true;
      if (!told?.isRefused) onNotShown(pid, error);
      // What it was before is not true any more.
      if (told) board.removeSession(hubId, id);
    }
    this.told.set(id, { hubId, what, readAt, at, isRefused, ...more });
  }

  private takeOff(hubId: string, id: string): void {
    if (this.told.delete(id)) this.given.board.removeSession(hubId, id);
  }
}
