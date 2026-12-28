import { ERROR_STATUS, ErrorCode, Route } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { Hono } from 'hono';
import type { z } from 'zod';

/** What does the work of a route. It gets the body after it was checked. */
type Handler<R extends Route> = (
  body: R extends { body: z.ZodType } ? z.output<R['body']> : undefined
) => unknown;

export type Handlers<Routes extends Record<string, Route>> = {
  [Name in keyof Routes]: Handler<Routes[Name]>;
};

/** Called for a fault while a request is answered, with the name of the route. */
export type OnFault = (route: string, fault: unknown) => void;

const MAX_BODY_KB = 64;
const FAULT = 'The hub has a fault. Its log says where.';
/** What letItFinish() takes of a body that nobody reads. */
const MAX_REST_BYTES = 1024 * 1024;
const REST_MS = 500;
const JSON_TYPE = /^application\/json[ \t]*(;|$)/i;

const answer = (status: number, content: unknown) =>
  new Response(JSON.stringify(content), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * Every message is written here and never quotes what was sent: neither a value nor the
 * name of a field that is not known.
 */
const refuse = (code: ErrorCode, message: string) =>
  answer(ERROR_STATUS[code], { code, message });

const invalid = (message: string) => refuse('INVALID_REQUEST', message);

/** What is wrong with a body, without a word of it. zod's own text has some. */
function expectedInstead(issues: z.core.$ZodIssue[]): string {
  const lines = issues.slice(0, 5).map((issue) => {
    // Known names only: a shape of the contract has no record with free keys.
    const place = issue.path.length > 0 ? issue.path.join('.') : 'The body';
    switch (issue.code) {
      case 'unrecognized_keys':
        return `${place} has a field that this route does not know`;
      case 'invalid_type':
        return `${place} has to be there, as ${issue.expected}`;
      case 'invalid_format':
        return `${place} has to be a valid ${issue.format}`;
      default:
        return `${place} is not what the contract says`;
    }
  });
  return `${lines.join('. ')}. The shape is in openapi.json.`;
}

/** The text of a body, or why there is none. It never holds more than the limit. */
async function readText(request: Request): Promise<string | Response> {
  const tooLarge = () =>
    invalid(`A body can have ${MAX_BODY_KB} kB at most. Send less.`);
  const max = MAX_BODY_KB * 1024;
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
  if (!request.body || request.body.locked) return;
  const reader = request.body.getReader();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), REST_MS);
  });
  try {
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
  const text = await readText(request);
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
 * The routes of the contract as an app of Hono, which is used in this file and nowhere
 * else (D-06). What every route has in common is here, so that a handler cannot forget it:
 *
 * - a body is read only as `application/json`. Hono reads one whatever it says it is, and a
 *   website may send `text/plain` without asking first;
 * - an answer goes through its schema, which drops every field that is not in it.
 *
 * Tests give it routes of their own, for what the routes of today do not use.
 */
export function createApi<Routes extends Record<string, Route>>(
  routes: Routes,
  handlers: Handlers<Routes>,
  onFault: OnFault
): Hono {
  const api = new Hono();
  // Also for a wrong method: the contract has no code of its own for that.
  api.notFound(() =>
    refuse('NOT_FOUND', 'There is no such route. The list is in openapi.json.')
  );
  // Only what is outside of the routes below, such as a fault of Hono.
  api.onError((err) => {
    onFault('-', err);
    return refuse('INTERNAL', FAULT);
  });

  api.use(async (context, next) => {
    await next();
    await letItFinish(context.req.raw);
  });

  for (const [name, route] of Object.entries<Route>(routes)) {
    // B-114 checks the scope of the device here. Until then nobody may serve one.
    if (route.scope !== 'public') {
      throw new MControlError(
        `The route ${name} needs the scope "${route.scope}", and the hub cannot check scopes yet (B-114). Take it out.`,
        'ROUTE_NOT_PUBLIC'
      );
    }
    const handler = handlers[name] as (body: unknown) => unknown;
    api.on(route.method, route.path, async (context) => {
      try {
        const read = await readBody(route, context.req.raw);
        if (read instanceof Response) return read;
        return answer(200, route.response.parse(await handler(read.body)));
      } catch (err) {
        onFault(name, err);
        return refuse('INTERNAL', FAULT);
      }
    });
  }
  return api;
}
