import {
  type AgentSession,
  type Device,
  type KnownDevice,
  type Notice,
  SESSION_CONTENT,
  type SharedSettings,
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
  settings: SharedSettings;
}

/** How much of an entity a device may see. A higher one has all of a lower one. */
const NOTHING = 0;
const WITHOUT_CONTENT = 1;
const ALL = 2;
type Amount = typeof NOTHING | typeof WITHOUT_CONTENT | typeof ALL;

const NO_CONTENT = Object.fromEntries(
  SESSION_CONTENT.map((field) => [field, null])
) as Record<(typeof SESSION_CONTENT)[number], null>;

/** For a device that has the scope of the topic. */
const AMOUNTS: {
  [Topic in TopicName]: (device: Device, entity: Entities[Topic]) => Amount;
} = {
  sessions(device, { sensitivity }) {
    const isHere = device.place === 'this-machine';
    // By what may leave, so that a word that this does not know stays here.
    const mayLeave = sensitivity === 'status-only' || sensitivity === 'full';
    if (!isHere && !mayLeave) return NOTHING;
    return device.scopes.includes('content') &&
      (isHere || sensitivity === 'full')
      ? ALL
      : WITHOUT_CONTENT;
  },
  devices: () => ALL,
  settings: () => ALL,
};

function amountOf<Topic extends TopicName>(
  device: Device,
  topic: Topic,
  entity: Entities[Topic] | undefined
): Amount {
  return entity && device.scopes.includes(TOPICS[topic].scope)
    ? AMOUNTS[topic](device, entity)
    : NOTHING;
}

/** The entity as this device may see it. undefined: it may not know that there is one. */
export function viewOf<Topic extends TopicName>(
  device: Device,
  topic: Topic,
  entity: Entities[Topic]
): Entities[Topic] | undefined {
  const amount = amountOf(device, topic, entity);
  if (amount === NOTHING) return undefined;
  // Only a session has content.
  return amount === ALL ? entity : { ...entity, ...NO_CONTENT };
}

/**
 * Whether a device gets what was said in a session: a browser on this machine that sees all of the
 * session. So no device elsewhere, however much it may see, and not the command line, which is on this
 * machine and has the scope.
 */
export const mayReadConversation = (
  device: KnownDevice,
  session: AgentSession
): boolean =>
  device.client === 'browser' &&
  device.place === 'this-machine' &&
  amountOf(device, 'sessions', session) === ALL;

/**
 * Whether a device can have the hub show the window of a session or open its folder. That happens on the screen of
 * this machine, so it is for a browser here, as the conversation is.
 */
export const mayActOn = (device: KnownDevice, session: AgentSession): boolean =>
  device.scopes.includes('control') && mayReadConversation(device, session);

/** What was wrong at the start of the hub is for who looks after it. */
export const noticesFor = (device: Device, notices: Notice[]): Notice[] =>
  device.scopes.includes('admin') ? notices : [];

/**
 * Whether a device may see less of an entity now than of the same one before. `now` is
 * undefined when it is not there any more: then nothing of it may be seen.
 */
export function wasPulledBack<Topic extends TopicName>(
  device: Device,
  topic: Topic,
  before: Entities[Topic],
  now: Entities[Topic] | undefined
): boolean {
  return amountOf(device, topic, now) < amountOf(device, topic, before);
}
