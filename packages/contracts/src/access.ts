import { z } from 'zod';
import { Id } from './values.js';

/** What a device may do. None of them includes another one, not even `admin`. */
export const Scope = z.enum([
  'status',
  'content',
  'approve',
  'control',
  'admin',
  'ingest',
]);
export type Scope = z.infer<typeof Scope>;

/** Who sends a request. The hub sets all of it with the credential. */
export const Device = z.object({
  hubId: Id,
  id: Id,
  place: z
    .enum(['this-machine', 'elsewhere'])
    .describe(
      'Set with the credential, never taken from an address. Only a device on this machine gets a "local-only" session.'
    ),
  scopes: z.array(Scope),
});
export type Device = z.infer<typeof Device>;
