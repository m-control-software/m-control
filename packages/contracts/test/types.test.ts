import { expect, it } from 'vitest';
import { z } from 'zod';
import type { AgentSession, Route, Scope, Topic } from '@m-control/contracts';

/**
 * What the compiler refuses. `pnpm typecheck` is the check here: a line below that
 * compiles after all makes its `@ts-expect-error` an error.
 */

const response = z.object({});
const route = { method: 'GET', path: '/api/x', response } as const;

it('a route needs a scope, or the word public', () => {
  const routes: Route[] = [
    { ...route, scope: 'status' },
    { ...route, scope: 'public' },
    // @ts-expect-error without a scope
    { ...route },
    // @ts-expect-error a scope that is undefined
    { ...route, scope: undefined },
    // @ts-expect-error an unknown scope
    { ...route, scope: 'everybody' },
  ];
  expect(routes).toHaveLength(5);
});

it('a route has a body when it does something, and only then', () => {
  const post = { path: '/api/x', scope: 'admin', response } as const;
  const routes: Route[] = [
    { ...post, method: 'POST', body: response },
    // @ts-expect-error a POST without a body
    { ...post, method: 'POST' },
    // @ts-expect-error a GET with a body
    { ...post, method: 'GET', body: response },
  ];
  expect(routes).toHaveLength(3);
});

it('only a route that reads has a query, and it is texts', () => {
  const query = z.strictObject({ a: z.string(), b: z.string().optional() });
  const get = { ...route, scope: 'status' } as const;
  const routes: Route[] = [
    { ...get },
    { ...get, query },
    // @ts-expect-error a number, which no address has
    { ...get, query: z.strictObject({ a: z.number() }) },
    // @ts-expect-error a POST with a query
    { ...get, method: 'POST', body: response, query },
  ];
  expect(routes).toHaveLength(4);
});

it('a topic needs a scope, and cannot be public', () => {
  const topics: Topic[] = [
    { scope: 'status', entity: response },
    // @ts-expect-error without a scope
    { entity: response },
    // @ts-expect-error public is not a scope
    { scope: 'public', entity: response },
  ];
  expect(topics).toHaveLength(3);
});

it('public is no scope of a device', () => {
  // @ts-expect-error public is not a scope
  const scope: Scope = 'public';
  expect(scope).toBe('public');
});

it('a session cannot be built without its sensitivity', () => {
  const rest = {} as Omit<AgentSession, 'sensitivity'>;
  // @ts-expect-error without its sensitivity
  const session: AgentSession = rest;
  expect(session).toEqual({});
});
