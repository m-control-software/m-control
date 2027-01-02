import { z } from 'zod';
import type { Scope } from './access.js';
import { ConversationQuery, SessionConversation } from './conversation.js';
import { HookEvent, HookEventTaken } from './hook-event.js';
import { SessionActed, SessionAction } from './session-action.js';
import { SettingsChange, SharedSettings } from './settings.js';
import { SignIn, SignedIn } from './sign-in.js';

interface AnyRoute {
  path: `/api/${string}`;
  /** A scope, or the word that says that the route needs none. */
  scope: Scope | 'public';
  response: z.ZodType;
}

/** What a query is made of: texts with a shape. The hub refuses to start with one that is not strict. */
type Query = z.ZodObject<
  Record<string, z.ZodType<string | undefined, string | undefined>>
>;

/**
 * A route that only reads. It has no body. What it is asked for is in its query, which is a part of
 * the address: so an id or a cursor, and never a text or a path.
 */
export interface GetRoute extends AnyRoute {
  method: 'GET';
  query?: Query;
  body?: never;
}

/** A route that does something. Its body extends `Action`, but for the sign-in and what a hook says. */
export interface PostRoute extends AnyRoute {
  method: 'POST';
  query?: never;
  body: z.ZodType;
}

export type Route = GetRoute | PostRoute;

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
  signIn: {
    method: 'POST',
    path: '/api/sign-in',
    scope: 'public',
    body: SignIn,
    response: SignedIn,
  },
  changeSettings: {
    method: 'POST',
    path: '/api/settings',
    scope: 'admin',
    body: SettingsChange,
    response: SharedSettings,
  },
  /** A `GET`, because what a `POST` with a scope answers is kept for a day. */
  sessionConversation: {
    method: 'GET',
    path: '/api/session-conversation',
    scope: 'content',
    query: ConversationQuery,
    response: SessionConversation,
  },
  /** Two routes and not one with a word: the audit tells them apart by their name. */
  sessionWindow: {
    method: 'POST',
    path: '/api/session-window',
    scope: 'control',
    body: SessionAction,
    response: SessionActed,
  },
  sessionFolder: {
    method: 'POST',
    path: '/api/session-folder',
    scope: 'control',
    body: SessionAction,
    response: SessionActed,
  },
  /** The only one with this scope, and no action: nothing of it is kept. */
  hookEvent: {
    method: 'POST',
    path: '/api/hook-event',
    scope: 'ingest',
    body: HookEvent,
    response: HookEventTaken,
  },
} as const satisfies Record<string, Route>;
