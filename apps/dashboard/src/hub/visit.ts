import type { CredentialStore } from './credential';
import type { SignInResult } from './sign-in';
import type { Known } from './who-am-i';

/** How things are between this browser and the hub. The page says exactly one of them. */
export type SignInState =
  | { is: 'signed-in'; since: string }
  /** `wasBefore`: it has a credential, and the hub does not know that one. */
  | { is: 'not-signed-in'; wasBefore: boolean }
  | { is: 'code-refused' }
  | { is: 'sign-in-failed' }
  | { is: 'no-answer' };

export interface Visit {
  /** The one of the address, which is out of it by now. */
  code: string | null;
  store: Pick<CredentialStore, 'read' | 'keep' | 'canKeep'>;
  whoAmI(credential: string): Promise<Known>;
  signIn(code: string): Promise<SignInResult>;
  now(): Date;
}

/**
 * What the page does when it is loaded. A browser that is signed in spends no code, so opening the
 * dashboard every day adds no device. The credential is replaced only by one that the hub has just
 * handed out, and never deleted.
 */
export async function visit({
  code,
  store,
  whoAmI,
  signIn,
  now,
}: Visit): Promise<SignInState> {
  const kept = store.read();
  if (kept) {
    const known = await whoAmI(kept.credential);
    if (known === 'known') return { is: 'signed-in', since: kept.since };
    if (known === 'no-answer') return { is: 'no-answer' };
  }
  if (code === null || !store.canKeep())
    return { is: 'not-signed-in', wasBefore: kept !== null };

  const result = await signIn(code);
  switch (result.is) {
    case 'no-answer':
      return { is: 'no-answer' };
    case 'refused':
      return { is: 'code-refused' };
    case 'failed':
      return { is: 'sign-in-failed' };
    case 'signed-in': {
      const since = now().toISOString();
      const { credential, device } = result.answer;
      return store.keep({ credential, device: device.id, since })
        ? { is: 'signed-in', since }
        : { is: 'not-signed-in', wasBefore: kept !== null };
    }
  }
}
