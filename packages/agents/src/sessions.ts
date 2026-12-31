import type { AgentSession } from '@m-control/contracts';
import type {
  EntryFault,
  Found,
  HeldSession,
  ObservedSession,
  Parts,
  Process,
  Reading,
} from './facts';
import { follow, type Moment, type Seen, waits } from './history';
import {
  idOf,
  isSame,
  isSameAsEnded,
  nameOf,
  type Owner,
  type PerProcess,
} from './identity';
import { isGone, statusOf } from './status';

export interface SessionsOf extends Owner {
  readonly kind: AgentSession['statusSource'];
  readonly perProcess: PerProcess;
  /** For how long a reading is told as what is now. */
  readonly freshMs: number;
}

interface Held {
  readonly id: string;
  /** All that is known of what it is. It never gets less. */
  parts: Parts;
  readonly foundAt: Moment;
  /** The last good reading. null: it is there, and was never read. */
  seen: Seen | null;
  /** The number of the read that gave it. */
  lastRead: number;
  /** Final. */
  end: { readonly at: Moment; readonly since: number } | null;
}

/** An entry that gave no reading. */
interface Unread extends Parts {
  readonly process: Process | null;
}

/**
 * The sessions of one source, over time. It takes what each read gave, and tells what is known
 * now. It reads nothing and knows no clock.
 */
export class Sessions {
  private list: Held[] = [];
  /**
   * Sessions that are over and not shown: over at the first look, or dismissed. Remembered for as
   * long as the source lists them, or one read without a start time would bring them back.
   */
  private hidden: Parts[] = [];
  private reads = 0;

  constructor(private readonly of: SessionsOf) {}

  /** The sessions that the source is asked about: those that have not ended. */
  held(): HeldSession[] {
    return this.list
      .filter((held) => held.end === null)
      .map(({ id, parts }) => ({ id, ...parts }));
  }

  /**
   * Takes what one read gave that began at `at`, and says what is wrong with single sessions. It
   * has gone through checked(). A read that failed is not taken at all.
   */
  take(found: Found, at: Moment): EntryFault[] {
    this.reads += 1;
    const faults: EntryFault[] = [];
    if (!found.absent) {
      const without = this.takeReadings(found.sessions, at, faults);
      for (const entry of [...without, ...found.notRead])
        this.takeUnread(entry, at);
      const listed: Parts[] = [...found.sessions, ...found.notRead];
      this.hidden = this.hidden.filter((ended) =>
        listed.some((entry) => isSameAsEnded(this.of.perProcess, ended, entry))
      );
    }
    for (const { id, process } of found.missing) {
      const held = this.list.find((h) => h.id === id);
      if (held && held.lastRead !== this.reads)
        this.endIfGone(held, process, at);
    }
    return faults;
  }

  /** Stops showing a session that has ended. false: there is none with this id that has. */
  dismiss(id: string): boolean {
    const held = this.list.find((h) => h.id === id && h.end !== null);
    if (!held) return false;
    this.list = this.list.filter((h) => h !== held);
    this.hidden.push(held.parts);
    return true;
  }

  all(now: Moment): ObservedSession[] {
    return this.list.map((held) => this.tell(held, now));
  }

  /** Gives the entries that name no session, or one that came twice. */
  private takeReadings(
    readings: readonly Reading[],
    at: Moment,
    faults: EntryFault[]
  ): Unread[] {
    const without: Unread[] = [];
    const leaveOut = (reading: Reading, reason: EntryFault['reason']) => {
      faults.push({ reason, pid: reading.pid, field: null });
      without.push(reading);
    };

    // First whose each one is, so that two of one session are found before any counts.
    const whose = new Map<Held, Reading[]>();
    const fresh: Held[] = [];
    for (const reading of readings) {
      const name = nameOf(this.of.perProcess, reading);
      if (name === null) {
        leaveOut(reading, 'unnamed');
        continue;
      }
      let held = this.find(reading, fresh);
      if (held === 'over') continue;
      if (isOver(reading)) {
        if (!held) {
          // Over before anybody saw it, so nobody is told.
          this.hidden.push(partsOf(reading));
          continue;
        }
      } else if (!held || (held.seen === null && !fresh.includes(held))) {
        // Also instead of one that was never read: that one gives its place to the session that
        // it turned out to be.
        held = { ...this.start(name, at), lastRead: this.reads };
        fresh.push(held);
      }
      whose.set(held, [...(whose.get(held) ?? []), reading]);
    }

    for (const [held, [reading, ...more]] of whose) {
      if (more.length > 0) {
        leaveOut(reading, 'twice');
        continue;
      }
      if (fresh.includes(held)) {
        this.list = this.list.filter(
          (h) => h.end !== null || !this.isIt(h, reading)
        );
        this.list.push(held);
      }
      this.takeReading(held, reading, at);
    }
    return without;
  }

  private takeReading(held: Held, reading: Reading, at: Moment): void {
    held.lastRead = this.reads;
    held.seen = follow(held.seen ?? undefined, reading, at);
    held.parts = {
      pid: held.parts.pid,
      startTime: reading.startTime ?? held.parts.startTime,
      agentId: reading.agentId ?? held.parts.agentId,
    };
    if (held.seen.status === 'ended')
      held.end = { at, since: held.seen.statusSince ?? at.wall };
  }

  /** "This one is there, and I could not read it." */
  private takeUnread(entry: Unread, at: Moment): void {
    const its = this.list.filter((h) => h.end === null && this.isIt(h, entry));
    const notInList = its.filter((h) => h.lastRead !== this.reads);
    for (const held of notInList) this.endIfGone(held, entry.process, at);
    const isKnown =
      notInList.length > 0 ||
      (its.length > 0 && this.of.perProcess === 'one') ||
      // Where a process has several, it can be another one than the one that has ended.
      ((this.of.perProcess === 'one' || entry.agentId !== null) &&
        this.hasEnded(entry));
    if (isKnown || entry.pid === null || isGone(entry.process)) return;
    this.list.push(this.start(entry, at));
  }

  /** The session of a reading. The one that was read last, when it can be two. */
  private find(reading: Reading, fresh: Held[]): Held | 'over' | undefined {
    const [first] = [...this.list, ...fresh]
      .filter((h) => h.end === null && this.isIt(h, reading))
      .sort((a, b) => b.lastRead - a.lastRead);
    return first ?? (this.hasEnded(reading) ? 'over' : undefined);
  }

  private isIt(held: Held, entry: Parts): boolean {
    return isSame(this.of.perProcess, held.parts, entry);
  }

  private hasEnded(entry: Parts): boolean {
    return [
      ...this.hidden,
      ...this.list.filter((h) => h.end !== null).map((h) => h.parts),
    ].some((ended) => isSameAsEnded(this.of.perProcess, ended, entry));
  }

  private start(from: Parts, at: Moment): Held {
    const parts = partsOf(from);
    return {
      id: idOf(this.of, parts),
      parts,
      foundAt: at,
      seen: null,
      lastRead: 0,
      end: null,
    };
  }

  private endIfGone(held: Held, process: Process | null, at: Moment): void {
    if (held.end === null && held.parts.pid !== null && isGone(process))
      held.end = { at, since: at.wall };
  }

  private tell(held: Held, now: Moment): ObservedSession {
    const { seen, end } = held;
    const at = end?.at ?? seen?.at ?? held.foundAt;
    const told = statusOf({
      process: null,
      turn: null,
      requests: null,
      unread: false,
      verified: true,
      ...seen?.facts,
      ended: end !== null,
      // An end is final, and what was never read cannot get old.
      fresh: end !== null || seen === null || isFresh(at, now, this.of.freshMs),
    });
    const since =
      told.status === 'stale'
        ? at.wall
        : (end?.since ?? seen?.statusSince ?? null);
    return {
      hubId: this.of.hubId,
      id: held.id,
      agent: this.of.agent,
      surface: seen?.reading.surface ?? null,
      project: seen?.reading.project ?? null,
      title: seen?.reading.title ?? null,
      branch: seen?.reading.branch ?? null,
      status: told.status,
      verified: told.verified,
      lastStatus: told.lastStatus,
      statusSince: since === null ? null : iso(since),
      statusSource: this.of.kind,
      readAt: iso(at.wall),
      openRequests: end !== null ? 0 : openIn(seen),
    };
  }
}

const partsOf = ({ pid, startTime, agentId }: Parts): Parts => ({
  pid,
  startTime,
  agentId,
});

const isOver = (reading: Reading) =>
  reading.ended || (reading.pid !== null && isGone(reading.process));

const openIn = (seen: Seen | null) =>
  seen?.requests ? waits(seen.requests).length : null;

/**
 * Both clocks have to say so. The clock of the day alone keeps a reading young when it is set
 * back, and the other one alone does when the machine slept. A reading from the future is old.
 */
function isFresh(at: Moment, now: Moment, freshMs: number): boolean {
  const byDay = now.wall - at.wall;
  return byDay >= 0 && byDay <= freshMs && now.elapsed - at.elapsed <= freshMs;
}

const iso = (wall: number) => new Date(wall).toISOString();
