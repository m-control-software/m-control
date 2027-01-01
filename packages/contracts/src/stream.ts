import { z } from 'zod';
import { KnownDevice, type Scope } from './access.js';
import { AgentSession } from './session.js';
import { SharedSettings } from './settings.js';
import { Id, Time } from './values.js';

/** What the event stream reports on. Each topic declares who may read it. */
export interface Topic {
  scope: Scope;
  entity: z.ZodType;
}

export const TOPICS = {
  sessions: { scope: 'status', entity: AgentSession },
  devices: { scope: 'admin', entity: KnownDevice },
  settings: { scope: 'status', entity: SharedSettings },
} as const satisfies Record<string, Topic>;

/**
 * Where the stream is, a WebSocket, and the codes with which the hub closes it. They say what
 * the client does next; above 4000 it is the HTTP status of the same error. After any other
 * code, or none, the connection was lost: connect again, with the last cursor.
 *
 * A client offers no subprotocol. The hub takes up none, and a browser breaks the connection then.
 */
export const STREAM = {
  path: '/api/stream',
  closeCodes: {
    /** `hello` was not valid, or a message came after it. Do not try again by yourself. */
    INVALID_REQUEST: 4400,
    /** No credential that the hub knows, or none in time. Get a new one. */
    NOT_SIGNED_IN: 4401,
    /** This device has the scope of no topic. Do not try again. */
    NOT_ALLOWED: 4403,
    /** The hub stops. Connect again with the last cursor, after a growing pause. */
    STOPPED: 1001,
    /** The message was too large. Do not try again. */
    TOO_LARGE: 1009,
    /** Too many streams are open. Connect again later. */
    TOO_MANY: 1013,
  },
} as const;

export const Cursor = z
  .string()
  .min(1)
  .describe(
    'Everything up to and including this message. Send it back unchanged to go on from there. Only the hub can read it.'
  );

/** The first message of a client, and the only one. The hub sends nothing before it. */
export const StreamHello = z
  .strictObject({
    type: z.literal('hello'),
    credential: z
      .string()
      .min(1)
      .describe('Of this device. Never send it in the address or in a header.'),
    cursor: Cursor.nullable().describe(
      'The last one that you got. null: you have none.'
    ),
  })
  .describe(
    'The first message of a client, and the only one. Open the WebSocket without a subprotocol: the hub takes up none.'
  );
export type StreamHello = z.infer<typeof StreamHello>;

/**
 * Something was wrong when this hub started. A page shows a text of its own for each kind, until
 * the user closes it. A new kind needs a new version, and a page that knows it.
 */
export const Notice = z
  .object({
    kind: z
      .enum([
        'store-replaced',
        'devices-lost',
        'devices-not-opened',
        'config-not-used',
      ])
      .describe(
        '"store-replaced": the store was damaged, and the hub began an empty one. "devices-lost": the same for the list of devices, so every browser has to sign in again. "devices-not-opened": that list could not be opened, and nobody can sign in until the hub is started again. "config-not-used": the user config could not be used, so only one config folder is read of each agent that it is about.'
      ),
  })
  .describe(
    'What was wrong when this hub started. `mctl hub status` says more, such as the name of the file.'
  );
export type Notice = z.infer<typeof Notice>;

/**
 * The first message of the hub. A client of another version reads `contractVersion` in it and
 * nothing else, so that field stays as it is in every version.
 */
export const StreamStart = z.object({
  type: z.literal('start'),
  contractVersion: z.int().positive(),
  hubId: Id,
  startedAt: Time.describe(
    'When this hub was started. The same for as long as it runs, so it says whether a notice is the one that you have shown.'
  ),
  demo: z
    .boolean()
    .describe(
      'true: the sessions of this hub are made up. Show none of them without saying so. The same for every device, and for as long as the hub runs.'
    ),
  resumed: z
    .boolean()
    .describe(
      'true: the hub goes on from your cursor. false: a snapshot follows.'
    ),
  notices: z
    .array(Notice)
    .describe(
      'The same for as long as this hub runs. Empty when nothing was wrong, and for a client without the scope "admin".'
    ),
});
export type StreamStart = z.infer<typeof StreamStart>;

export const StreamSnapshot = z
  .object({
    type: z.literal('snapshot'),
    cursor: Cursor,
    sessions: z.array(AgentSession),
    devices: z
      .array(KnownDevice)
      .describe('Empty for a client that may not see them.'),
    settings: SharedSettings.nullable().describe(
      'null: this client may not read them.'
    ),
  })
  .describe(
    'Everything that this client may see. It replaces all that the client has.'
  );
export type StreamSnapshot = z.infer<typeof StreamSnapshot>;

export const SessionChanged = z
  .object({
    type: z.literal('changed'),
    topic: z.literal('sessions'),
    cursor: Cursor,
    entity: AgentSession,
  })
  .describe(
    'The whole new state of one session. One that ends comes as this, with the status "ended".'
  );
export type SessionChanged = z.infer<typeof SessionChanged>;

export const DeviceChanged = z
  .object({
    type: z.literal('changed'),
    topic: z.literal('devices'),
    cursor: Cursor,
    entity: KnownDevice,
  })
  .describe('The whole state of one device. A new one comes as this.');
export type DeviceChanged = z.infer<typeof DeviceChanged>;

export const SettingsChanged = z
  .object({
    type: z.literal('changed'),
    topic: z.literal('settings'),
    cursor: Cursor,
    entity: SharedSettings,
  })
  .describe(
    'All shared settings after a change of one or more. Whoever made the change gets it too. They are never gone, so there is no other message for them.'
  );
export type SettingsChanged = z.infer<typeof SettingsChanged>;

export const SessionGone = z
  .object({
    type: z.literal('gone'),
    topic: z.literal('sessions'),
    cursor: Cursor,
    hubId: Id,
    id: Id,
  })
  .describe(
    'The hub does not show this session any more, or this client may not see it any more.'
  );
export type SessionGone = z.infer<typeof SessionGone>;

export const DeviceGone = z
  .object({
    type: z.literal('gone'),
    topic: z.literal('devices'),
    cursor: Cursor,
    hubId: Id,
    id: Id,
  })
  .describe(
    'This device was removed, and its credential works no more. The device itself is not told: its stream ends with 4401.'
  );
export type DeviceGone = z.infer<typeof DeviceGone>;

/**
 * In two steps, by `type` and then by `topic`. With both kinds of one type in one list, zod
 * throws when it checks the first message, and nothing before that notices.
 */
export const StreamMessage = z.discriminatedUnion('type', [
  StreamStart,
  StreamSnapshot,
  z.discriminatedUnion('topic', [
    SessionChanged,
    DeviceChanged,
    SettingsChanged,
  ]),
  z.discriminatedUnion('topic', [SessionGone, DeviceGone]),
]);
export type StreamMessage = z.infer<typeof StreamMessage>;
