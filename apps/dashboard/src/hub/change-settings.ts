import {
  ERROR_STATUS,
  ROUTES,
  type SettingsChange,
} from '@m-control/contracts';

/** Only the limits that change. */
export type LimitsChange = Omit<SettingsChange, 'idempotencyKey'>;

/**
 * What came of it. `crossed`: the alert limit would not have been below the takeover limit.
 * `failed`: the hub answered, and did not do it. `no-answer`: nobody knows whether it did.
 */
export type ChangeResult =
  | 'ok'
  | 'crossed'
  | 'not-signed-in'
  | 'failed'
  | 'no-answer';

/** A hub that is there answers in a few milliseconds. */
const LIMIT_MS = 2000;

/**
 * Asks the hub for other settings. The answer has no value for the page: those come on the stream,
 * in the same order for every screen. Every call is a new intent, so nothing is sent again here.
 */
export async function changeSettings(
  change: LimitsChange,
  credential: string,
  pageAddress: string,
  ask: typeof fetch
): Promise<ChangeResult> {
  const { path, method } = ROUTES.changeSettings;
  const stop = new AbortController();
  const limit = setTimeout(() => stop.abort(), LIMIT_MS);
  try {
    const { ok, status } = await ask(new URL(path, pageAddress), {
      method,
      headers: {
        authorization: `Bearer ${credential}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ idempotencyKey: crypto.randomUUID(), ...change }),
      signal: stop.signal,
    });
    if (ok) return 'ok';
    // The page sends nothing that the contract refuses, so this is the only thing that is left.
    if (status === ERROR_STATUS.INVALID_REQUEST) return 'crossed';
    return status === ERROR_STATUS.NOT_SIGNED_IN ? 'not-signed-in' : 'failed';
  } catch {
    return 'no-answer';
  } finally {
    clearTimeout(limit);
  }
}
