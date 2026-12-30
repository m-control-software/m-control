import { Health, ROUTES } from '@m-control/contracts';

const Versioned = Health.pick({ contractVersion: true });

/**
 * The version of the contract in an answer of the health or in `start`. Only this field is the same
 * in every version, so it is read before anything else. null: this is not from a hub.
 */
export const versionIn = (answer: unknown): number | null =>
  Versioned.safeParse(answer).data?.contractVersion ?? null;

/** The version of the contract that the hub speaks. null: no hub has answered. */
export async function askHealth(
  pageAddress: string,
  signal: AbortSignal,
  ask: typeof fetch
): Promise<number | null> {
  try {
    const answer = await ask(new URL(ROUTES.health.path, pageAddress), {
      cache: 'no-store',
      signal,
    });
    return versionIn(await answer.json());
  } catch {
    // Nobody is there, or too late, or another program has the port. The page says it the same way.
    return null;
  }
}
