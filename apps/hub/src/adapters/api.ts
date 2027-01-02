import { upgradeWebSocket } from '@hono/node-server';
import {
  Action,
  type Device,
  ERROR_STATUS,
  ErrorCode,
  Route,
  STREAM,
  Scope,
} from '@m-control/contracts';
import { MControlError, withDemoCommands } from '@m-control/core';
import { type Context, Hono } from 'hono';
import { matchedRoutes } from 'hono/route';
import { z } from 'zod';
import { type Actions, type Answer, refusal } from '../app/actions';
import { Refused } from '../app/refused';
import { type Address, type RouteScope, decide, factsOf } from '../domain/gate';
import { NO_PAGE, type PageFile, isKept } from './page';
import type { StreamSockets } from './stream-ws';

export interface Env {
  Bindings: Address;
  /** Set by the gate. null for a route without a scope. */
  Variables: { device: Device | null };
}

/** What does the work of a route. It gets the body and the query after they were checked. */
type Handler<R extends Route> = (
  body: R extends { body: z.ZodType } ? z.output<R['body']> : undefined,
  asked: {
    /** Who asks. null: nobody that is known, on a route without a scope. */
    device: Device | null;
    query: R extends { query: z.ZodType } ? z.output<R['query']> : undefined;
  }
) => unknown;

export type Handlers<Routes extends Record<string, Route>> = {
  [Name in keyof Routes]: Handler<Routes[Name]>;
};

export interface ApiOptions {
  /** The device that a credential belongs to. */
  find(credential: string): Device | undefined;
  /** Called for a fault while a request is answered, with the name of the route. */
  onFault(route: string, fault: unknown): void;
  /** What runs each action once. */
  actions: Pick<Actions, 'run'>;
  /** Without it, the event stream is a path that nobody has. */
  streams?: StreamSockets;
  /** The page of the dashboard. Without it, `/` says that there is none. */
  page?: readonly PageFile[];
  /** Then what is said in place of the page names the commands of the demo. */
  isDemo?: boolean;
}

/** What a body can have at most. That of a hook event is four words. */
const maxKbOf = ({ scope }: Route) => (scope === 'ingest' ? 1 : 64);
const FAULT = 'The hub has a fault. Its log says where.';
/** The action had begun. Without these words somebody would try again with a new key. */
const FAULT_AFTER = `${FAULT} This may have been done all the same. Sending the same request again is safe: it is not done a second time. Look at how things are before you send it with a new key.`;
/** It had not, or not because of this request. */
const FAULT_BEFORE = `${FAULT} Nothing was done with this request. Send it again, with the same idempotencyKey.`;
/** What letItFinish() takes of a body that nobody reads. */
const MAX_REST_BYTES = 1024 * 1024;
const REST_MS = 500;
const JSON_TYPE = /^application\/json[ \t]*(;|$)/i;

/**
 * The most that an action may answer, in characters. It names ids and states, and is kept for a
 * day, so more is a mistake in its code.
 */
const MAX_ACTION_ANSWER = 16 * 1024;

const send = ({ status, content }: Pick<Answer, 'status' | 'content'>) =>
  new Response(content, {
    status,
    headers: {
      'content-type': 'application/json',
      // It can hold what the user and an agent said, and that is on no disk of a browser.
      'cache-control': 'no-store',
      // How to sign in. A browser opens no window for this scheme.
      ...(status === ERROR_STATUS.NOT_SIGNED_IN && {
        'www-authenticate': 'Bearer',
      }),
    },
  });

/**
 * Every message is written here and never quotes what was sent: neither a value nor the
 * name of a field that is not known.
 */
const refuse = (code: ErrorCode, message: string) =>
  send(refusal(code, message));

/** The address and the origin are checked for it, and who it is with its first message. */
const STREAM_ROUTE = { scope: 'public' } as const;

const isForWebSocket = (headers: Headers) =>
  headers.get('upgrade')?.toLowerCase() === 'websocket';

const invalid = (message: string) => refuse('INVALID_REQUEST', message);

/** What is wrong with a body or a query, without a word of it. zod's own text has some. */
function expectedInstead(
  issues: z.core.$ZodIssue[],
  whole = 'The body',
  part = 'field'
): string {
  const lines = issues.slice(0, 5).map((issue) => {
    // Known names only: a shape of the contract has no record with free keys.
    const place = issue.path.length > 0 ? issue.path.join('.') : whole;
    switch (issue.code) {
      case 'unrecognized_keys':
        return `${place} has a ${part} that this route does not know`;
      case 'invalid_type':
        return `${place} has to be there, as ${issue.expected}`;
      case 'invalid_format':
        if (issue.format === 'regex') return `${place} does not have its shape`;
        return `${place} has to be a valid ${issue.format}`;
      default:
        return `${place} is not what the contract says`;
    }
  });
  return `${lines.join('. ')}. The shape is in openapi.json.`;
}

/** The text of a body, or why there is none. It never holds more than the limit. */
async function readText(
  request: Request,
  maxKb: number
): Promise<string | Response> {
  const tooLarge = () =>
    invalid(`A body can have ${maxKb} kB at most. Send less.`);
  const max = maxKb * 1024;
  if (Number(request.headers.get('content-length')) > max) return tooLarge();
  const chunks: Uint8Array[] = [];
  let size = 0;
  // Not `for await`: that hangs up on the client when it ends early.
  const reader = request.body?.getReader();
  try {
    // A client can leave out the length, so what counts is what arrives.
    for (;;) {
      const next = await reader?.read();
      if (next === undefined || next.done) break;
      size += next.value.length;
      if (size > max) return tooLarge();
      chunks.push(next.value);
    }
  } catch {
    // No fault of the hub, and hardly anybody is left who reads this.
    return invalid('The body did not arrive in full. Send it again.');
  } finally {
    reader?.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf-8');
}

/**
 * Lets a client finish that still sends a body which nobody reads, within limits. It gets its
 * answer after that: one that is hung up on while it sends can lose the answer. Windows does
 * that now and then.
 */
async function letItFinish(request: Request): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), REST_MS);
  });
  try {
    // In here, because asking for the body throws when the address has a user name in it.
    if (!request.body || request.body.locked) return;
    const reader = request.body.getReader();
    for (let size = 0; size < MAX_REST_BYTES; ) {
      const next = await Promise.race([reader.read(), late]);
      if (next === undefined || next.done) break;
      size += next.value.length;
    }
  } catch {
    // The client is gone. That is as good as finished.
  } finally {
    clearTimeout(timer);
  }
}

/** The body for the handler, or the answer when there is none. */
async function readBody(
  route: Route,
  request: Request
): Promise<{ body: unknown } | Response> {
  if (route.method === 'GET') return { body: undefined };
  if (!JSON_TYPE.test(request.headers.get('content-type') ?? ''))
    return invalid('Send the body with the content type application/json.');
  const text = await readText(request, maxKbOf(route));
  if (text instanceof Response) return text;
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    // The error quotes the text.
    return invalid('The body has to be valid JSON.');
  }
  const checked = route.body.safeParse(content);
  return checked.success
    ? { body: checked.data }
    : invalid(expectedInstead(checked.error.issues));
}

/**
 * The query for the handler, or the answer when it is not right. A query is a part of the address, so
 * nothing of it is quoted, a name that the route does not know least of all.
 */
function readQuery(
  { query }: Route,
  url: string
): { query: unknown } | Response {
  const sent = [...new URL(url).searchParams];
  if (query === undefined)
    return sent.length === 0
      ? { query: undefined }
      : invalid('This route takes no query. Send the address without it.');
  if (new Set(sent.map(([name]) => name)).size < sent.length)
    return invalid('The query has a name twice. Send each once.');
  const checked = query.safeParse(Object.fromEntries(sent));
  return checked.success
    ? { query: checked.data }
    : invalid(expectedInstead(checked.error.issues, 'The query', 'parameter'));
}

/**
 * Whoever is known and changes something. A public route has nobody whom a key could belong to. What a hook
 * reports is none: it does nothing by itself, twice is as once, and the store would get a row for each event.
 */
const isAction = ({ method, scope }: Route) =>
  method === 'POST' && scope !== 'public' && scope !== 'ingest';

/**
 * What an action is about: the names of the fields that it has besides its key, as the schema of
 * its route has them. So nothing that a client made up can be in it, and no value.
 */
const subjectOf = ({ body: schema }: Route, body: object) =>
  schema instanceof z.ZodObject
    ? Object.keys(schema.shape)
        .filter((name) => name !== 'idempotencyKey' && name in body)
        .join(' ')
    : '';

/**
 * What the compiler does not see: a cast, a table that was put together at run time, and two
 * routes for one request, of which only the first would ever run.
 */
function checkRoutes(routes: Record<string, Route>): void {
  const names = new Map<string, string>();
  for (const [name, route] of Object.entries(routes)) {
    const { scope, method, path } = route;
    if (scope !== 'public' && !Scope.safeParse(scope).success)
      throw new MControlError(
        `The route ${name} does not say which scope it needs. Give it one of ${Scope.options.join(', ')}, or "public".`,
        'ROUTE_WITHOUT_SCOPE'
      );
    if (
      isAction(route) &&
      !(
        route.body instanceof z.ZodObject &&
        // The very one of the contract: not one that is optional, or any text.
        route.body.shape['idempotencyKey'] === Action.shape.idempotencyKey
      )
    )
      throw new MControlError(
        `The route ${name} is an action, and its body does not have the key of every action. Make it with Action.extend({ … }).`,
        'ROUTE_WITHOUT_KEY'
      );
    if (
      route.query !== undefined &&
      !(
        route.query instanceof z.ZodObject &&
        route.query.def.catchall instanceof z.ZodNever
      )
    )
      throw new MControlError(
        `The route ${name} has a query that drops what it does not know, or is no object. Make it with z.strictObject({ … }).`,
        'ROUTE_WITH_OPEN_QUERY'
      );
    const other = names.get(`${method} ${path}`);
    if (other !== undefined)
      throw new MControlError(
        `The routes ${other} and ${name} are both ${method} ${path}. Give one of them another path, or take it out.`,
        'ROUTE_TWICE'
      );
    names.set(`${method} ${path}`, name);
  }
}

/**
 * The routes of the contract as an app of Hono, which is used in this file and nowhere
 * else (D-06). What every route has in common is here, so that a handler cannot forget it:
 *
 * - the gate stands before all of them, and before what no route has: see decide();
 * - a body is read only as `application/json`. Hono reads one whatever it says it is, and a
 *   website may send `text/plain` without asking first;
 * - a query is refused when the route does not declare all of it, and never quoted;
 * - an answer goes through its schema, which drops every field that is not in it, and no browser
 *   keeps it;
 * - an action runs once for each key, see Actions. That comes last, so a request that was refused
 *   before does not use its key up.
 *
 * The files of the page are no routes of the contract. They are registered as routes are, one
 * function each, and so the gate stands before them too.
 *
 * Every request comes with the address of the hub: `api.fetch(request, address)`. Without one,
 * nothing passes. Tests give it routes of their own, for what the routes of today do not use.
 */
export function createApi<Routes extends Record<string, Route>>(
  routes: Routes,
  handlers: Handlers<Routes>,
  { find, onFault, actions, streams, page, isDemo = false }: ApiOptions
): Hono<Env> {
  checkRoutes(routes);
  const api = new Hono<Env>();
  // Only what is outside of the routes below, such as a fault of Hono.
  api.onError((err) => {
    onFault('-', err);
    return refuse('INTERNAL', FAULT);
  });

  // First, so that it is there for what the gate refuses too.
  api.use(async (context, next) => {
    await next();
    await letItFinish(context.req.raw);
  });

  /**
   * The route of each function that Hono can run. Not looked up by the path: Hono decodes one,
   * and two routes can fit the same request. Another answer to "which route" than the one of
   * Hono would be a way around the gate.
   */
  const routeOf = new Map<unknown, { scope: RouteScope }>();
  api.use(async (context, next) => {
    // Hono runs what fits in this order, and none of ours passes on to the next.
    const route = matchedRoutes(context)
      .map(({ handler }) => routeOf.get(handler))
      .find((found) => found !== undefined);
    const { headers, url } = context.req.raw;
    const verdict = decide(context.env, factsOf(headers, url), route, find);
    if (!verdict.passed) return refuse(verdict.code, verdict.message);
    // The adapter makes a GET of every upgrade and throws the answer away, so the function of
    // a route would run for nothing.
    if (isForWebSocket(headers) && route !== STREAM_ROUTE)
      return invalid(`Only ${STREAM.path} is a WebSocket.`);
    context.set('device', verdict.device);
    await next();
  });

  if (streams) {
    const openStream = async (context: Context<Env>) => {
      const { headers, url } = context.req.raw;
      if (isForWebSocket(headers)) {
        // Not ok: Node has not made an upgrade of it, because a header was missing.
        const answer = await upgradeWebSocket(
          context,
          streams.accept(context.env, factsOf(headers, url)),
          { onError: (fault) => onFault('stream', fault) }
        );
        if (answer.ok) return answer;
      }
      return invalid('This is a WebSocket. Open it as one.');
    };
    routeOf.set(openStream, STREAM_ROUTE);
    api.get(STREAM.path, openStream);
  }

  for (const [name, route] of Object.entries<Route>(routes)) {
    const handler = handlers[name] as (
      body: unknown,
      asked: { device: Device | null; query: unknown }
    ) => unknown;
    /** Never rejects: whatever goes wrong is an answer too. */
    const answerTo = async (
      body: unknown,
      asked: { device: Device | null; query: unknown }
    ): Promise<Answer> => {
      try {
        const content = JSON.stringify(
          route.response.parse(await handler(body, asked))
        );
        if (isAction(route) && content.length > MAX_ACTION_ANSWER)
          throw new MControlError(
            `The answer of the action ${name} is too large. Give only ids and states.`,
            'ACTION_ANSWER_TOO_LARGE'
          );
        return { status: 200, content, outcome: 'ok' };
      } catch (err) {
        if (err instanceof Refused) return refusal(err.code, err.message);
        onFault(name, err);
        return refusal('INTERNAL', isAction(route) ? FAULT_AFTER : FAULT);
      }
    };
    const run = async (context: Context<Env>) => {
      try {
        const checked = readQuery(route, context.req.url);
        if (checked instanceof Response) return checked;
        const read = await readBody(route, context.req.raw);
        if (read instanceof Response) return read;
        const { body } = read;
        const device = context.get('device');
        const asked = { device, query: checked.query };
        if (!isAction(route) || device === null)
          return send(await answerTo(body, asked));
        return send(
          await actions.run(
            device,
            { action: name, subject: subjectOf(route, body as Action) },
            body as Action,
            () => answerTo(body, asked)
          )
        );
      } catch (err) {
        if (err instanceof Refused) return refuse(err.code, err.message);
        onFault(name, err);
        return refuse('INTERNAL', isAction(route) ? FAULT_BEFORE : FAULT);
      }
    };
    routeOf.set(run, route);
    api.on(route.method, route.path, run);
  }

  for (const file of page ?? []) {
    const { headers, body } = file;
    const sendFile = ({ req }: Context<Env>) =>
      isKept(req.raw.headers.get('if-none-match'), file)
        ? new Response(null, { status: 304, headers })
        : new Response(body, { headers });
    routeOf.set(sendFile, file);
    api.get(file.path, sendFile);
  }
  if (!page) {
    const { status, headers, text } = NO_PAGE;
    const words = isDemo ? withDemoCommands(text) : text;
    const sayThereIsNone = () => new Response(words, { status, headers });
    routeOf.set(sayThereIsNone, { scope: 'page' });
    api.get('/', sayThereIsNone);
  }
  return api;
}
