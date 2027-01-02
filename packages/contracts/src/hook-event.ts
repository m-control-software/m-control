import { z } from 'zod';

/** What a word of an agent looks like. With this shape, no prompt, path or mail address can be one. */
export const HookWord = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,128}$/)
  .describe('A name or an id: letters, digits, "_" and "-", 128 at most.');
export type HookWord = z.infer<typeof HookWord>;

/**
 * What happened in a session of an agent, as its hook says it. It is the word of a stranger: the hub
 * finds the session by itself, takes no time from it, and no event takes a wait away that it knows of.
 *
 * It has no field for a text, a path, a title or the name of a tool, and gets none: it comes from a
 * payload that has all of them.
 */
export const HookEvent = z
  .strictObject({
    harness: z
      .enum(['claude', 'test'])
      .describe(
        'The agent that ran the hook. "test": a trial of `mctl hub hooks try`. The hub counts it and does nothing else.'
      ),
    event: HookWord.describe(
      'The name that the agent gives the event. One that the hub does not know changes nothing.'
    ),
    sessionId: HookWord.nullable().describe(
      'The id that the agent gives its session. It is not the id of a session of the hub. null: the agent did not say.'
    ),
    kind: HookWord.nullable().describe(
      'Of an event that has several: which one, such as the type of a notification. null: it has none.'
    ),
  })
  .describe(
    'What a hook of an agent says. It needs the scope "ingest" and has no idempotencyKey: the same one twice is the same as once, and the hub keeps nothing of it.'
  );
export type HookEvent = z.infer<typeof HookEvent>;

export const HookEventTaken = z
  .object({ taken: z.literal(true) })
  .describe(
    'The event was taken. It is the same for a session that the hub knows and for one that it does not know.'
  );
export type HookEventTaken = z.infer<typeof HookEventTaken>;
