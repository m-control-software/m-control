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
  afterReading,
  hasClosed,
  hear,
  type HookFacts,
  type HookSays,
  withHooks,
} from './hook-facts';
import {
  idOf,
  isSame,
  isSameAsEnded,
  nameOf,
  type Owner,
  type PerProcess,
} from './identity';
import { isGone, statusOf } from './status';

/**
 * For so many reads in a row a session that is over and hidden may be missing from the list before
 * it is forgotten. One read proves nothing: a file can be missing while it is written.
 */
const READS_TO_FORGET = 10;

export interface SessionsOf extends Owner {
  /** What is told of the profile. `profile` is what names it in an id. */
  readonly label: string | null;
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
  /** What its hooks have said since. null: nothing that counts. */
  hooks: HookFacts | null;
  /** When the read began that found its last wait closed, by the clock that nobody can set. */
  closedAt: number | null;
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
  private hidden: { readonly parts: Parts; missedReads: number }[] = [];
  /** Every id that a client may have seen. None is given a second time. */
  private readonly givenIds = new Set<string>();
  private reads = 0;

  constructor(private readonly of: SessionsOf) {}

  /** The sessions that the source is asked about: those that have not ended. */
  held(): HeldSession[] {
    return this.list
      .filter((held) => held.end === null)
      .map(({ id, parts }) => ({ id, ...parts }));
  }

  /** What a source finds its conversation by, also when it has ended. null: nobody is told of it. */
  whose(id: string): (Parts & { readonly since: string | null }) | null {
    const held = this.list.find((h) => h.id === id);
    return held
      ? { ...held.parts, since: held.seen?.reading.since ?? null }
      : null;
  }

  /**
   * Takes what a hook says of the sessions with this id of the agent: two processes can have one chat. It makes
   * none, and changes none that has ended. false: there is none.
   */
  hear(agentId: string, says: HookSays, at: Moment): boolean {
    const its = this.list.filter(
      (h) => h.end === null && h.parts.agentId === agentId
    );
    for (const held of its)
      held.hooks = hear(held.hooks, says, held.seen, at, held.closedAt);
    return its.length > 0;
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
      for (const ended of this.hidden)
        ended.missedReads = listed.some((entry) =>
          isSameAsEnded(this.of.perProcess, ended.parts, entry)
        )
          ? 0
          : ended.missedReads + 1;
      this.hidden = this.hidden.filter((h) => h.missedReads < READS_TO_FORGET);
    }
    const byId = new Map(this.list.map((held) => [held.id, held]));
    for (const { id, process } of found.missing) {
      const held = byId.get(id);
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
    this.hide(held.parts);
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
          this.hide(partsOf(reading));
          continue;
        }
      } else if (!held || (held.seen === null && !fresh.includes(held))) {
        // Also instead of one that was never read: that one gives its place, and all that was
        // known of it, to the session that it turned out to be.
        const parts = held ? joined(held.parts, reading) : partsOf(reading);
        const id = this.newId(
          nameOf(this.of.perProcess, parts) ?? name,
          held?.id
        );
        held = {
          ...this.start(id, parts, at),
          lastRead: this.reads,
          hooks: held?.parts.agentId === parts.agentId ? held.hooks : null,
        };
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
        this.show(held);
      }
      this.takeReading(held, reading, at);
    }
    return without;
  }

  private takeReading(held: Held, reading: Reading, at: Moment): void {
    held.lastRead = this.reads;
    const before = { ...held };
    held.seen = follow(held.seen ?? undefined, reading, at);
    held.parts = joined(held.parts, reading);
    if (held.parts.agentId === before.parts.agentId) {
      if (hasClosed(before, held.seen)) held.closedAt = at.elapsed;
      held.hooks = afterReading(held.hooks, held.seen);
    } else {
      // What was said of the chat before is not about the new one.
      held.hooks = null;
      held.closedAt = null;
    }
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
    this.show(this.start(this.newId(entry), partsOf(entry), at));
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
      ...this.hidden.map((h) => h.parts),
      ...this.list.filter((h) => h.end !== null).map((h) => h.parts),
    ].some((ended) => isSameAsEnded(this.of.perProcess, ended, entry));
  }

  /** An id that no other session had. `own` is the one that it has already, if it has one. */
  private newId(name: Parts, own?: string): string {
    for (let earlier = 0; ; earlier += 1) {
      const id = idOf(this.of, name, earlier);
      if (id === own || !this.givenIds.has(id)) return id;
    }
  }

  private start(id: string, parts: Parts, at: Moment): Held {
    return {
      id,
      parts,
      foundAt: at,
      seen: null,
      hooks: null,
      closedAt: null,
      lastRead: 0,
      end: null,
    };
  }

  private show(held: Held): void {
    this.givenIds.add(held.id);
    this.list.push(held);
  }

  private hide(parts: Parts): void {
    this.hidden.push({ parts, missedReads: 0 });
  }

  private endIfGone(held: Held, process: Process | null, at: Moment): void {
    if (held.end === null && held.parts.pid !== null && isGone(process))
      held.end = { at, since: at.wall };
  }

  private tell(held: Held, now: Moment): ObservedSession {
    const { seen, end } = held;
    const at = end?.at ?? seen?.at ?? held.foundAt;
    const hooked = end ? null : withHooks(held.hooks, seen);
    const told = statusOf({
      process: null,
      turn: null,
      requests: null,
      unread: false,
      verified: true,
      ...seen?.facts,
      ...(hooked && { requests: hooked.requests.map(({ kind }) => kind) }),
      ...(hooked && !hooked.isInFiles && { verified: false }),
      ended: end !== null,
      // An end is final, and what was never read cannot get old.
      fresh: end !== null || seen === null || isFresh(at, now, this.of.freshMs),
    });
    const since =
      told.status === 'stale'
        ? at.wall
        : hooked
          ? hooked.since
          : (end?.since ?? seen?.statusSince ?? null);
    return {
      hubId: this.of.hubId,
      id: held.id,
      agent: this.of.agent,
      profile: this.of.label,
      surface: seen?.reading.surface ?? null,
      project: seen?.reading.project ?? null,
      title: seen?.reading.title ?? null,
      branch: seen?.reading.branch ?? null,
      status: told.status,
      verified: told.verified,
      lastStatus: told.lastStatus,
      statusSince: since === null ? null : iso(since),
      statusSource: hooked ? 'hooks' : this.of.kind,
      readAt: iso(at.wall),
      openRequests: hooked
        ? waits(hooked.requests).length
        : end !== null
          ? 0
          : openIn(seen),
      pid: held.parts.pid,
    };
  }
}

/** A name never gets weaker: what this reading lacks is still known. */
const joined = (known: Parts, now: Parts): Parts => ({
  pid: known.pid,
  startTime: now.startTime ?? known.startTime,
  agentId: now.agentId ?? known.agentId,
});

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
