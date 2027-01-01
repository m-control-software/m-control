import { Action, type Route } from '@m-control/contracts';
import { z } from 'zod';
import type { Handlers } from '../src/adapters/api';

/**
 * Routes that exist only in tests, for all that the routes of today do not use: a scope, an
 * action, a fault, an answer that takes a while.
 */
export const TEST_ROUTES = {
  echo: {
    method: 'POST',
    path: '/api/test/echo',
    scope: 'control',
    body: Action.extend({
      text: z.string(),
      list: z.array(z.object({ n: z.number() })).optional(),
    }),
    response: z.object({ text: z.string() }),
  },
  fault: {
    method: 'POST',
    path: '/api/test/fault',
    scope: 'admin',
    body: Action.extend({ text: z.string() }),
    response: z.object({}),
  },
  wrong: {
    method: 'GET',
    path: '/api/test/wrong',
    scope: 'content',
    response: z.object({ a: z.string() }),
  },
  /** What `mctl` may not do. */
  approve: {
    method: 'POST',
    path: '/api/test/approve',
    scope: 'approve',
    body: Action,
    response: z.object({ approved: z.boolean() }),
  },
  slow: {
    method: 'GET',
    path: '/api/test/slow',
    scope: 'public',
    response: z.object({ done: z.boolean() }),
  },
} as const satisfies Record<string, Route>;

export const TEST_HANDLERS: Handlers<typeof TEST_ROUTES> = {
  echo: ({ text }) => ({ text, more: 'NOT_IN_THE_SHAPE' }),
  // As JSON.parse and others do: the message quotes the data, over several lines.
  fault: ({ text }) => {
    throw new TypeError(`cannot use ${text}\n    at ${text} (${text}.js:1:1)`);
  },
  wrong: () => ({ a: 5 }),
  approve: () => ({ approved: true }),
  slow: () =>
    new Promise((resolve) => setTimeout(() => resolve({ done: true }), 1000)),
};
