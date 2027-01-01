import { ERROR_STATUS, ROUTES, SignedIn } from '@m-control/contracts';

/** What came of a code. `failed`: the hub answered, and could not sign anybody in. */
export type SignInResult =
  | { is: 'signed-in'; answer: SignedIn }
  | { is: 'refused' | 'failed' | 'no-answer' };

/**
 * Trades the one-time code for a credential of this browser. Nothing of it is ever logged.
 *
 * It has no limit. A hub that hangs trades the code when it goes on, also when nobody waits for the
 * answer any more, and then it has a device that no browser holds.
 */
export async function signIn(
  code: string,
  pageAddress: string,
  ask: typeof fetch
): Promise<SignInResult> {
  const { path, method } = ROUTES.signIn;
  let status: number;
  let content: unknown;
  try {
    const answer = await ask(new URL(path, pageAddress), {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    status = answer.status;
    content = answer.ok ? await answer.json() : undefined;
  } catch (err) {
    // An answer that is no JSON came from somebody. Everything else: nobody is there.
    return { is: err instanceof SyntaxError ? 'failed' : 'no-answer' };
  }
  if (status === ERROR_STATUS.NOT_SIGNED_IN) return { is: 'refused' };
  const { data } = SignedIn.safeParse(content);
  return data ? { is: 'signed-in', answer: data } : { is: 'failed' };
}
