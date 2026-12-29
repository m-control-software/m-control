import {
  type AgentSession,
  type Device,
  type KnownDevice,
  SESSION_CONTENT,
  TOPICS,
} from '@m-control/contracts';

/**
 * Who may see what. Everything that leaves the hub on the stream goes through viewOf(), and
 * nothing else decides it: a snapshot, a change, and what a client has missed. It is the promise
 * that nothing about a `local-only` session leaves this machine.
 */

export type TopicName = keyof typeof TOPICS;

/** What each topic is about. */
export interface Entities {
  sessions: AgentSession;
  devices: KnownDevice;
}

type View<Entity> = (device: Device, entity: Entity) => Entity | undefined;

const NO_CONTENT = Object.fromEntries(
  SESSION_CONTENT.map((field) => [field, null])
) as Record<(typeof SESSION_CONTENT)[number], null>;

/** For a device that has the scope of the topic. */
const VIEWS: { [Topic in TopicName]: View<Entities[Topic]> } = {
  sessions(device, session) {
    const isHere = device.place === 'this-machine';
    const { sensitivity } = session;
    // By what may leave, so that a word that this does not know stays here.
    const mayLeave = sensitivity === 'status-only' || sensitivity === 'full';
    if (!isHere && !mayLeave) return undefined;
    const hasContent =
      device.scopes.includes('content') && (isHere || sensitivity === 'full');
    return hasContent ? session : { ...session, ...NO_CONTENT };
  },
  devices: (_device, known) => known,
};

/** The entity as this device may see it. undefined: it may not know that there is one. */
export function viewOf<Topic extends TopicName>(
  device: Device,
  topic: Topic,
  entity: Entities[Topic]
): Entities[Topic] | undefined {
  return device.scopes.includes(TOPICS[topic].scope)
    ? VIEWS[topic](device, entity)
    : undefined;
}
