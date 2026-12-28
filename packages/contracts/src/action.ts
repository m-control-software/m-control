import { z } from 'zod';
import { Id } from './values.js';

/**
 * The base of the body of every action: `Action.extend({ … })`. It refuses a field
 * that it does not know, because a misspelled one must not be ignored.
 */
export const Action = z
  .strictObject({
    idempotencyKey: Id.describe(
      'Made by the client, once per intent. Send it again when you repeat the same request.'
    ),
  })
  .describe('The base of every action, which adds its own fields.');
export type Action = z.infer<typeof Action>;
