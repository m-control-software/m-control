import { z } from 'zod';

export const ErrorCode = z.enum([
  'INVALID_REQUEST',
  'NOT_SIGNED_IN',
  'NOT_ALLOWED',
  'NOT_FOUND',
  'IDEMPOTENCY_KEY_REUSED',
  'OUTCOME_UNKNOWN',
  'INTERNAL',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ERROR_STATUS = {
  INVALID_REQUEST: 400,
  /** Without a valid credential. */
  NOT_SIGNED_IN: 401,
  /** Without the needed scope, or from a foreign `Origin` or `Host`. */
  NOT_ALLOWED: 403,
  /** Also for what the device may not see: `NOT_ALLOWED` would say that it exists. */
  NOT_FOUND: 404,
  /** The key was used for another action or another body. Nothing ran. */
  IDEMPOTENCY_KEY_REUSED: 409,
  /** The hub stopped while the action ran. It does not run again by itself. */
  OUTCOME_UNKNOWN: 409,
  INTERNAL: 500,
} as const satisfies Record<ErrorCode, number>;

/** The answer to every request that failed. */
export const ApiError = z.object({
  code: ErrorCode,
  message: z
    .string()
    .min(1)
    .describe(
      'For people: what was expected and what to do next. It never quotes what was sent.'
    ),
});
export type ApiError = z.infer<typeof ApiError>;
