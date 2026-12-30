import { z } from 'zod';

/** What the page keeps of its sign-in. The storage belongs to the address, so each hub has its own. */
const Kept = z.object({
  credential: z.string().min(1),
  /** Which device of the hub this browser is. */
  device: z.string(),
  /** By the clock of this browser. */
  since: z.string(),
});
export type Kept = z.infer<typeof Kept>;

const KEY = 'm-control.credential';

/**
 * The one key in localStorage. There is no way to delete it: a hub that does not know the credential
 * now can know it again after its next start, when it could not open its list of devices.
 */
export class CredentialStore {
  constructor(private readonly from: Pick<Window, 'localStorage'>) {}

  /** null: there is none, or nothing that this page can read. */
  read(): Kept | null {
    const text = this.attempt((storage) => storage.getItem(KEY));
    if (!text) return null;
    try {
      return Kept.safeParse(JSON.parse(text)).data ?? null;
    } catch {
      // Not the message: it quotes the text.
      return null;
    }
  }

  /** False when it could not be written. */
  keep(kept: Kept): boolean {
    return this.write(KEY, JSON.stringify(kept));
  }

  /** Asked before a code is traded: a credential that nobody can keep only makes one more device. */
  canKeep(): boolean {
    const probe = `${KEY}.probe`;
    const worked = this.write(probe, 'x');
    this.attempt((storage) => storage.removeItem(probe));
    return worked;
  }

  private write(key: string, text: string): boolean {
    return (
      this.attempt((storage) => {
        storage.setItem(key, text);
        return true;
      }) ?? false
    );
  }

  /** A browser whose storage is turned off, or full, throws. For the page that is one without any. */
  private attempt<T>(act: (storage: Storage) => T): T | undefined {
    try {
      return act(this.from.localStorage);
    } catch {
      return undefined;
    }
  }
}
