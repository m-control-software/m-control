import type { AgentSession, Device, KnownDevice } from '@m-control/contracts';
import type { Board } from './board';
import type { Devices } from './devices';
import { Refused } from './refused';

/** What says who has a session, as it is right now. */
export interface WhoHasIt {
  readonly board: Pick<Board, 'now'>;
  readonly devices: Pick<Devices, 'hubId' | 'known'>;
}

/**
 * The session, for a device that may do this with it, as both are right now. Everybody else gets one and the same
 * `NOT_FOUND`: another message would say what is there. Ask again after each wait: the device can have been
 * removed meanwhile, and the session can be gone.
 */
export function itsSession(
  { board, devices }: WhoHasIt,
  device: Device | null,
  id: string,
  may: (device: KnownDevice, session: AgentSession) => boolean
): AgentSession {
  const session = board.now('sessions', { hubId: devices.hubId, id });
  // Somebody can have written two entries with one id into the file. Then each of them counts.
  const its = devices.known().filter((known) => known.id === device?.id);
  if (
    session === undefined ||
    its.length === 0 ||
    !its.every((known) => may(known, session))
  )
    throw new Refused(
      'NOT_FOUND',
      'There is no such session. Load the list again.'
    );
  return session;
}
