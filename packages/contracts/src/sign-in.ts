import { z } from 'zod';
import { Device } from './access.js';

/**
 * How a browser gets its credential. This is no `Action`: nobody is signed in yet whom an
 * idempotency key could belong to. When the answer is lost, the user takes a new code.
 */
export const SignIn = z
  .strictObject({
    code: z
      .string()
      .min(1)
      .describe(
        'What the hub handed out on this machine a moment ago. It works once.'
      ),
  })
  .describe('No action: it has no idempotency key.');
export type SignIn = z.infer<typeof SignIn>;

export const SignedIn = z.object({
  credential: z
    .string()
    .min(1)
    .describe(
      'Send it as "Authorization: Bearer <credential>" with every request, unchanged. It is sent this once.'
    ),
  device: Device,
});
export type SignedIn = z.infer<typeof SignedIn>;
