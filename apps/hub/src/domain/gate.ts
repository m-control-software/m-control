import type { Device, ErrorCode, Scope } from '@m-control/contracts';

/**
 * Who gets in. Every request to the hub goes through decide(), before anything else looks at
 * it, and so has every connection of another kind, such as a WebSocket. It knows nothing of
 * HTTP servers, so that all of them can use it.
 */

/** Where the hub listens, as every client writes it: `127.0.0.1:29640`. */
export interface Address {
  host: string;
  origin: string;
}

export function addressOf(port: number): Address {
  // Not put together by hand: port 80 is left out, by browsers too.
  const { host, origin } = new URL(`http://127.0.0.1:${port}`);
  return { host, origin };
}

/** What a request says about itself. null: it does not have that header. */
export interface Facts {
  host: string | null;
  origin: string | null;
  fetchSite: string | null;
  authorization: string | null;
  /** The origin of the address that it asks for. null: it has a user name in it. */
  target: string | null;
}

/**
 * `headers` has to give all lines of one name, joined by a comma, as `Headers` does. The
 * `headers` of a request of Node do not: they have only the first `Host`.
 */
export function factsOf(
  headers: { get(name: string): string | null },
  url: string
): Facts {
  const { origin, username, password } = new URL(url);
  return {
    host: headers.get('host'),
    origin: headers.get('origin'),
    fetchSite: headers.get('sec-fetch-site'),
    authorization: headers.get('authorization'),
    // Nobody sends one, and a request with it cannot be read any further.
    target: username || password ? null : origin,
  };
}

/**
 * What a request needs. `public`: no credential, but no page of another origin either. `page`: only
 * the address. That is the page of the dashboard itself, which a browser reaches by a link or
 * from a file, and nothing else: whatever is `page` can be opened by every website.
 */
export type RouteScope = Scope | 'public' | 'page';

export type Verdict =
  /** `device` is null for a route without a scope, also when there is a credential. */
  | { passed: true; device: Device | null }
  | { passed: false; code: ErrorCode; message: string };

const refuse = (code: ErrorCode, message: string): Verdict => ({
  passed: false,
  code,
  message,
});

/** One credential and nothing else. Two lines have a comma between them, so they do not fit. */
const BEARER = /^Bearer +([\w.~+/-]+=*)$/i;

/**
 * The checks, in this order (design of B-114, decision 6). The address is first, because it is
 * the only thing that tells a name of somebody else that leads to this machine. A route that
 * does not exist comes after the credential, so that only a device learns which ones do.
 *
 * A message says what is expected, and never what was sent.
 */
export function decide(
  address: Address,
  facts: Facts,
  route: { scope: RouteScope } | undefined,
  deviceOf: (credential: string) => Device | undefined
): Verdict {
  if (facts.host !== address.host || facts.target !== address.origin)
    return refuse(
      'NOT_ALLOWED',
      `The hub answers only under its own address. Use ${address.origin}.`
    );
  if (route?.scope === 'page') return { passed: true, device: null };
  const isForeign =
    (facts.origin !== null && facts.origin !== address.origin) ||
    (facts.fetchSite !== null &&
      facts.fetchSite !== 'same-origin' &&
      facts.fetchSite !== 'none');
  if (isForeign)
    return refuse(
      'NOT_ALLOWED',
      `In a browser, only a page of the hub itself may ask it. Open ${address.origin}.`
    );
  if (route?.scope === 'public') return { passed: true, device: null };

  const [, credential] = BEARER.exec(facts.authorization ?? '') ?? [];
  const device = credential === undefined ? undefined : deviceOf(credential);
  if (device === undefined)
    return refuse(
      'NOT_SIGNED_IN',
      'Send the credential of this device as "Authorization: Bearer <credential>", once. When it is not valid any more, get a new one in the way you got the first.'
    );
  if (route === undefined)
    return refuse(
      'NOT_FOUND',
      'There is no such route. The list is in openapi.json.'
    );
  if (!device.scopes.includes(route.scope))
    return refuse(
      'NOT_ALLOWED',
      `This needs the scope "${route.scope}", which this device does not have.`
    );
  return { passed: true, device };
}
