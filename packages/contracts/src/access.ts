import { z } from 'zod';
import { Id, Time } from './values.js';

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

/** What the hub shows of a device that it knows. Never a credential, nor its digest. */
export const KnownDevice = z
  .object({
    ...Device.shape,
    client: z
      .enum(['cli', 'browser', 'other'])
      .describe('"cli" is mctl. "other": a kind that this hub does not know.'),
    createdAt: Time.nullable().describe('When it was added. null: not known.'),
  })
  .describe('A device that can sign in, for who may see all of them.');
export type KnownDevice = z.infer<typeof KnownDevice>;
