import { z } from 'zod';
import { attempt, readJson } from './storage';

/** What the page keeps of its sign-in. The storage belongs to the address, so each hub has its own. */
const Kept = z.object({
  credential: z.string().min(1),
  /** Which device of the hub this browser is. */
  device: z.string(),
  /** By the clock of this browser. */
  since: z.string(),
});
export type Kept = z.infer<typeof Kept>;

export const CREDENTIAL_KEY = 'm-control.credential';

/**
 * One key in localStorage. There is no way to delete it: a hub that does not know the credential
 * now can know it again after its next start, when it could not open its list of devices.
 */
export class CredentialStore {
  constructor(private readonly from: Pick<Window, 'localStorage'>) {}

  /** null: there is none, or nothing that this page can read. */
  read(): Kept | null {
    return readJson(() => this.from.localStorage, CREDENTIAL_KEY, Kept);
  }

  /** False when it could not be written. */
  keep(kept: Kept): boolean {
    return this.write(CREDENTIAL_KEY, JSON.stringify(kept));
  }

  /** Asked before a code is traded: a credential that nobody can keep only makes one more device. */
  canKeep(): boolean {
    const probe = `${CREDENTIAL_KEY}.probe`;
    const worked = this.write(probe, 'x');
    attempt(() => this.from.localStorage.removeItem(probe));
    return worked;
  }

  private write(key: string, text: string): boolean {
    return (
      attempt(() => {
        this.from.localStorage.setItem(key, text);
        return true;
      }) ?? false
    );
  }
}
