import {
  ApiError,
  ERROR_STATUS,
  ROUTES,
  SessionActed,
} from '@m-control/contracts';

/** What the page can have the hub show on its computer, for an open session. */
export type Act = 'window' | 'folder';

/**
 * What came of it. The words of the contract, and three more. `unknown`: no answer came, or the hub stopped in the
 * middle, so nobody knows whether it was done. `not-allowed`: this screen may not do it, or the session is gone.
 * `fault`: the hub answered with something else, and did not say that it was done.
 */
export interface Acted {
  outcome: SessionActed['outcome'] | 'unknown' | 'not-allowed' | 'fault';
  program: SessionActed['program'];
}

/** The hub gives a helper ten seconds, and reads a file before that. */
const LIMIT_MS = 15_000;

/** Every call is a new intent with a key of its own, and nothing is sent again here. */
export async function actOnSession(
  act: Act,
  session: string,
  credential: string,
  pageAddress: string,
  ask: typeof fetch
): Promise<Acted> {
  const { path, method } =
    act === 'window' ? ROUTES.sessionWindow : ROUTES.sessionFolder;
  const without = (outcome: Acted['outcome']) => ({ outcome, program: null });
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), LIMIT_MS);
  try {
    const answer = await ask(new URL(path, pageAddress), {
      method,
      headers: {
        authorization: `Bearer ${credential}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), session }),
      signal: stop.signal,
    });
    const content: unknown = await answer.json();
    if (answer.ok) {
      const { data } = SessionActed.safeParse(content);
      return data
        ? { outcome: data.outcome, program: data.program }
        : without('fault');
    }
    if (ApiError.safeParse(content).data?.code === 'OUTCOME_UNKNOWN')
      return without('unknown');
    const { NOT_SIGNED_IN, NOT_ALLOWED, NOT_FOUND } = ERROR_STATUS;
    return [NOT_SIGNED_IN, NOT_ALLOWED, NOT_FOUND].some(
      (status) => status === answer.status
    )
      ? without('not-allowed')
      : without('fault');
  } catch {
    return without('unknown');
  } finally {
    clearTimeout(limit);
  }
}
