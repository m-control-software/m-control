import { z } from 'zod';
import type { Scope } from './access.js';

/** A route needs a scope, or has to say that it is public. */
export interface Route {
  method: 'GET' | 'POST';
  path: `/api/${string}`;
  scope: Scope | 'public';
  response: z.ZodType;
}

/** `contractVersion` stays as it is in every version, as in `StreamStart`. */
export const Health = z.object({
  status: z.literal('ok'),
  contractVersion: z.int().positive(),
});
export type Health = z.infer<typeof Health>;

export const ROUTES = {
  health: {
    method: 'GET',
    path: '/api/health',
    scope: 'public',
    response: Health,
  },
} as const satisfies Record<string, Route>;
