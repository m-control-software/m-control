import type { SessionConversation } from '@m-control/contracts';

// What is asked of a source that can read conversations, and what it answers.

/** A part of a conversation, without the session that it is of. */
export type ConversationPart = Omit<SessionConversation, 'hubId' | 'id'>;

/**
 * Why a conversation could not be read, as one word for the log of the hub.
 *
 * - `not-opened`: something there cannot be listed, looked at or read.
 * - `no-file`: it is a link, a pipe or a folder.
 * - `too-many-folders`: it is in none of the folders that are looked into, and there are more.
 * - `late`: no answer within the limit.
 * - `busy`: too many others wait for a read, or one of them hangs.
 * - `threw`: the source is broken.
 */
export type ConversationNotRead =
  | 'not-opened'
  | 'no-file'
  | 'too-many-folders'
  | 'late'
  | 'busy'
  | 'threw';

/** With one cursor at most. A cursor comes from a client, and only its shape was checked. */
export interface ConversationPlace {
  readonly before: string | null;
  readonly after: string | null;
}

export interface ConversationAsked extends ConversationPlace {
  readonly hubId: string;
  /** The id that clients have. */
  readonly id: string;
  /** The id that the agent gives its session. */
  readonly agentId: string | null;
  /** Since when the session is as it is. */
  readonly since: string | null;
}

export interface ConversationAnswer {
  readonly part: ConversationPart;
  /** null: there is nothing to tell. */
  readonly because: ConversationNotRead | null;
}

/** An answer without an entry. */
export const withoutEntries = (
  readable: Exclude<ConversationPart['readable'], 'yes'>
): ConversationPart => ({
  readable,
  // What a client has of a conversation that could not be read now is still right.
  reset: readable !== 'not-now',
  entries: [],
  more: false,
  older: null,
  newer: null,
});
