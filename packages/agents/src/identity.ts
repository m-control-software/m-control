import { createHash } from 'crypto';
import type { AgentSession } from '@m-control/contracts';
import type { Parts } from './facts';

/**
 * Whether a process of this source is one session, as Claude's with one file for each PID, or can
 * be several, as `codex app-server`. The item that brings a reader proves which, with a recording.
 */
export type PerProcess = 'one' | 'many';

/** The parts that name a session. null: they are not enough to tell it from another one. */
export function nameOf(per: PerProcess, parts: Parts): Parts | null {
  const { pid, startTime, agentId } = parts;
  if (pid === null)
    return agentId === null ? null : { pid, startTime: null, agentId };
  if (per === 'many')
    return agentId === null ? null : { pid, startTime, agentId };
  // With a start time the process alone names it, so that a new chat in the same terminal
  // stays the same tile: the tile is the place where you answer.
  return { pid, startTime, agentId: startTime === null ? agentId : null };
}

const contradict = (a: string | null, b: string | null) =>
  a !== null && b !== null && a !== b;

/**
 * Whether what was read belongs to this session, which lives. A part that is missing on one side
 * joins, and one that contradicts makes another session. So one read without a start time does
 * not end a session.
 */
export function isSame(per: PerProcess, held: Parts, now: Parts): boolean {
  if (held.pid !== now.pid || contradict(held.startTime, now.startTime))
    return false;
  const idCounts = per === 'many' || held.startTime === null;
  return !(idCounts && contradict(held.agentId, now.agentId));
}

/**
 * The same for a session that has ended, whose file can still be there. It takes less: a tile that
 * is over must never swallow a session that lives. So without the same process or the same id of
 * the agent, it takes no reading that knows more than it does.
 */
export function isSameAsEnded(
  per: PerProcess,
  ended: Parts,
  now: Parts
): boolean {
  if (ended.pid !== now.pid || contradict(ended.startTime, now.startTime))
    return false;
  const isSameProcess =
    ended.startTime !== null && ended.startTime === now.startTime;
  if (per === 'one' && isSameProcess) return true;
  if (contradict(ended.agentId, now.agentId)) return false;
  if (ended.agentId !== null && now.agentId !== null) return true;
  return !(
    (ended.startTime === null && now.startTime !== null) ||
    now.agentId !== null
  );
}

/** Whose sessions these are. */
export interface Owner {
  readonly hubId: string;
  readonly agent: AgentSession['agent'];
  readonly profile: string;
}

/**
 * The id that clients get: a UUID of version 8, made from the name. The hub stores nothing for it
 * and still makes the same one after a restart. Another way of making it loses every place on a
 * board that was stored by it (B-212). It is no secret.
 *
 * `earlier` is how many other sessions with exactly this name had an id before, because nothing
 * told them apart. It is 0 for whoever has a start time.
 */
export function idOf(
  { hubId, agent, profile }: Owner,
  name: Parts,
  earlier = 0
): string {
  const { pid, startTime, agentId } = name;
  const bytes = createHash('sha256')
    .update(
      JSON.stringify([
        ...[hubId, agent, profile, pid, startTime, agentId],
        ...(earlier > 0 ? [earlier] : []),
      ])
    )
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x80;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return bytes
    .toString('hex')
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
}
