import { z } from 'zod';
import { Id, Time } from './values.js';

/**
 * What a session said and did, in shapes that know no agent: the page shows them today, and the
 * chat of a later phase uses the same. Nothing here is kept or sent without a request for it.
 */

/**
 * How much there is at most. Of a text in characters, as JavaScript counts them, which no shape
 * can say: whoever makes an entry keeps to it, and cuts a longer text at its end.
 */
export const CONVERSATION_LIMITS = {
  /** Entries in one answer. */
  entries: 200,
  /** All texts in one answer together. */
  answer: 1_048_576,
  /** The text of a `said`. */
  said: 524_288,
  /** The whole command or plan of a call. */
  whole: 65_536,
  about: 300,
  tool: 80,
  questions: 10,
  choices: 10,
  question: 4_000,
  heading: 200,
  label: 500,
  description: 2_000,
} as const;

/** The number has 15 digits at most, so that every place is exact in JavaScript. */
export const ConversationCursor = z
  .string()
  .regex(/^[0-9a-f]{8}\.(0|[1-9][0-9]{0,14})$/)
  .describe(
    'A place in the conversation of one session. Send it back as it is, and read nothing from it. One that does not fit any more gives the end of the conversation anew. It is good after a restart of the hub.'
  );
export type ConversationCursor = z.infer<typeof ConversationCursor>;

export const ConversationQuery = z
  .strictObject({
    session: Id,
    before: ConversationCursor.optional(),
    after: ConversationCursor.optional(),
  })
  .describe(
    'Without a cursor: the end of the conversation. "before": what is older. "after": what is newer, the oldest first. The hub refuses a request with both.'
  );
export type ConversationQuery = z.infer<typeof ConversationQuery>;

const Text = z.string().min(1);

const Cut = z
  .int()
  .min(0)
  .describe('How many characters are missing at the end. 0: nothing is.');

/** What every entry has. */
const Entry = {
  id: Text.describe(
    'The same in every answer, until the conversation begins anew.'
  ),
  at: Time.nullable().describe('When it happened. null: not known.'),
};

export const ConversationSaid = z
  .object({
    kind: z.literal('said'),
    ...Entry,
    by: z.enum(['user', 'agent']),
    text: Text.describe(
      'Hostile input. Show it as text, and never as markup. It is Markdown most of the time.'
    ),
    cut: Cut,
    failed: z.boolean().describe('true: it is the error that ended the turn.'),
  })
  .describe('What the user or the agent said.');
export type ConversationSaid = z.infer<typeof ConversationSaid>;

export const ConversationQuestion = z
  .object({
    text: Text,
    heading: Text.nullable(),
    choices: z
      .array(z.object({ label: Text, description: Text.nullable() }))
      .max(CONVERSATION_LIMITS.choices),
  })
  .describe('A question of the agent, with what the user can choose from.');
export type ConversationQuestion = z.infer<typeof ConversationQuestion>;

export const ConversationCall = z
  .object({
    kind: z.literal('call'),
    ...Entry,
    does: z.enum([
      'read',
      'edit',
      'run',
      'search',
      'fetch',
      'ask',
      'delegate',
      'plan',
      'other',
    ]),
    tool: Text.describe('The name that the agent has for it.'),
    about: Text.nullable().describe(
      'One line: the file, the first line of the command, what is searched for. null: nobody can say.'
    ),
    whole: Text.nullable().describe(
      'The whole command or the whole plan, with its line breaks. null: it is neither.'
    ),
    cut: Cut.describe(
      'How many characters are missing in "whole" or in the questions. 0: nothing is.'
    ),
    questions: z
      .array(ConversationQuestion)
      .max(CONVERSATION_LIMITS.questions)
      .describe('Only with "ask", and empty with everything else.'),
  })
  .describe(
    'The agent uses a tool. What the tool was given as a whole is not here.'
  );
export type ConversationCall = z.infer<typeof ConversationCall>;

export const ConversationResult = z
  .object({
    kind: z.literal('result'),
    ...Entry,
    of: Text.describe(
      'The id of the call. It can come in a later answer than the call, and without it.'
    ),
    outcome: z
      .enum(['ok', 'failed', 'refused'])
      .nullable()
      .describe('"refused": the user did not allow it. null: not known.'),
  })
  .describe('How a call ended. What the tool gave is not here.');
export type ConversationResult = z.infer<typeof ConversationResult>;

export const ConversationNote = z
  .object({
    kind: z.literal('note'),
    ...Entry,
    is: z
      .enum(['interrupted', 'summarised', 'too-large'])
      .describe(
        'The user interrupted; the agent has summarised what was said before; a part is too large to show.'
      ),
  })
  .describe('Something about the conversation that nobody said.');
export type ConversationNote = z.infer<typeof ConversationNote>;

export const ConversationEntry = z.discriminatedUnion('kind', [
  ConversationSaid,
  ConversationCall,
  ConversationResult,
  ConversationNote,
]);
export type ConversationEntry = z.infer<typeof ConversationEntry>;

export const SessionConversation = z
  .object({
    hubId: Id,
    id: Id,
    readable: z
      .enum(['yes', 'no-conversation', 'not-yet', 'not-now'])
      .describe(
        '"no-conversation": nobody can read one for this kind of session. "not-yet": it has none so far. "not-now": it could not be read this time, so ask again later. With these three there is no entry.'
      ),
    reset: z
      .boolean()
      .describe(
        'true: this is the end of the conversation anew. Drop the entries that you have.'
      ),
    entries: z
      .array(ConversationEntry)
      .max(CONVERSATION_LIMITS.entries)
      .describe('In the order of the conversation.'),
    more: z
      .boolean()
      .describe(
        'Only after "after": there is more behind "newer". Ask again at once.'
      ),
    older: ConversationCursor.nullable().describe(
      'For "before". null: the conversation begins here, or there is none to read.'
    ),
    newer: ConversationCursor.nullable().describe(
      'For "after". null: there is none to read. Keep the one that you have then.'
    ),
  })
  .describe('A part of the conversation of one session.');
export type SessionConversation = z.infer<typeof SessionConversation>;
