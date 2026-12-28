import { z } from 'zod';
import type { Scope } from './access.js';
import { AgentSession } from './session.js';
import { Id } from './values.js';

/** What the event stream reports on. Each topic declares who may read it. */
export interface Topic {
  scope: Scope;
  entity: z.ZodType;
}

export const TOPICS = {
  sessions: { scope: 'status', entity: AgentSession },
} as const satisfies Record<string, Topic>;

export const Cursor = z
  .string()
  .min(1)
  .describe(
    'Everything up to and including this message. Send it back unchanged to go on from there. Only the hub can read it.'
  );

/**
 * The first message. A client of another version reads `contractVersion` in it and
 * nothing else, so that field stays as it is in every version.
 */
export const StreamStart = z.object({
  type: z.literal('start'),
  contractVersion: z.int().positive(),
  hubId: Id,
  resumed: z
    .boolean()
    .describe(
      'true: the hub goes on from your cursor. false: a snapshot follows.'
    ),
});
export type StreamStart = z.infer<typeof StreamStart>;

export const StreamSnapshot = z
  .object({
    type: z.literal('snapshot'),
    cursor: Cursor,
    sessions: z.array(AgentSession),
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

export const StreamMessage = z.discriminatedUnion('type', [
  StreamStart,
  StreamSnapshot,
  SessionChanged,
  SessionGone,
]);
export type StreamMessage = z.infer<typeof StreamMessage>;
