import {
  type Device,
  KnownDevice,
  Scope,
  type SignedIn,
} from '@m-control/contracts';
import { Refused } from './refused';

/**
 * Who may use the hub. A credential is a random text that its owner keeps. The hub keeps only a
 * digest of it, or, for the command line, the text in memory for as long as it runs.
 */

/**
 * A device as the file has it. An older and a newer hub share that file, so `client`, `place`
 * and `scopes` can have words that this one does not know, and there can be more fields. All of
 * it stays when this hub writes.
 */
export interface StoredDevice {
  id: string;
  client: string;
  place: string;
  scopes: string[];
  /** null: its credential is in no file. */
  digest: string | null;
  createdAt: string;
  [more: string]: unknown;
}

export interface DeviceList {
  formatVersion: 1;
  hubId: string;
  devices: StoredDevice[];
  [more: string]: unknown;
}

/** What only an adapter can do. */
export interface Secrets {
  random(): string;
  digest(secret: string): string;
  id(): string;
}

export interface DevicesOptions {
  /** What the last hub has saved, if anything. */
  list: DeviceList | undefined;
  /** Resolves when the list is on the disk, and rejects when the old one is still there. */
  save(list: DeviceList): Promise<void>;
  secrets: Secrets;
  now(): number;
  onSignIn(device: KnownDevice): void;
  /** The list of the first start could not be saved. The hub goes on without that. */
  onNotSaved(fault: unknown): void;
}

/** For people and for scanners that look for secrets. A client reads nothing from it. */
const PREFIX = 'mctl_';
const CODE_MS = 60_000;
export const MAX_CODES = 8;

const HERE = 'this-machine';
/**
 * Neither `approve` nor `control`: an agent with a shell could then approve its own request
 * with `mctl`, or start a session that asks nobody.
 */
const CLI_SCOPES: Scope[] = ['status', 'content'];
const BROWSER_SCOPES: Scope[] = [
  'status',
  'content',
  'approve',
  'control',
  'admin',
];

const isCli = ({ client }: StoredDevice) => client === 'cli';
const isScope = (word: string): word is Scope =>
  (Scope.options as string[]).includes(word);

export class Devices {
  /** What `mctl` gets over the local channel. It ends with this hub and is in no file. */
  readonly cliCredential: string;
  private readonly cliDigest: string;
  /** The codes that are open, the oldest first, and when each was made. */
  private readonly codes = new Map<string, number>();
  /** One change after the other, so that none is lost. */
  private lastChange: Promise<unknown> = Promise.resolve();

  private constructor(
    private list: DeviceList,
    private readonly options: DevicesOptions
  ) {
    const { secrets } = options;
    this.cliCredential = PREFIX + secrets.random();
    this.cliDigest = secrets.digest(this.cliCredential);
  }

  static async open(options: DevicesOptions): Promise<Devices> {
    const { secrets } = options;
    const list = options.list ?? {
      formatVersion: 1,
      hubId: secrets.id(),
      devices: [],
    };
    const devices = new Devices(list, options);
    if (!list.devices.some(isCli)) {
      // An entry of its own, so that its id stays the same from one hub to the next.
      const cli = devices.entry('cli', CLI_SCOPES, null);
      try {
        await devices.add(cli);
      } catch (err) {
        // Only who signs in now would be lost, and the sign-in finds that out by itself.
        devices.list = { ...list, devices: [...list.devices, cli] };
        options.onNotSaved(err);
      }
    }
    return devices;
  }

  get hubId(): string {
    return this.list.hubId;
  }

  /** The device that a credential belongs to. */
  find(credential: string): Device | undefined {
    const digest = this.options.secrets.digest(credential);
    if (digest === this.cliDigest) {
      const cli = this.list.devices.find(isCli);
      // What the file says about it does not count.
      return cli && this.device(cli, CLI_SCOPES);
    }
    const found = this.list.devices.find((entry) => entry.digest === digest);
    return found && this.trusted(found);
  }

  /** Every device that can sign in, for who may see them. */
  known(): KnownDevice[] {
    return this.list.devices.flatMap((entry) => {
      // The one of the command line has no digest, because its credential is in no file.
      const device =
        isCli(entry) && entry.digest === null
          ? this.device(entry, CLI_SCOPES)
          : this.trusted(entry);
      return device ? this.describe(entry, device) : [];
    });
  }

  /** A code for one sign-in, for whoever may use the local channel. */
  newCode(): string {
    for (const oldest of this.codes.keys()) {
      if (this.codes.size < MAX_CODES) break;
      this.codes.delete(oldest);
    }
    const code = this.options.secrets.random();
    this.codes.set(code, this.options.now());
    return code;
  }

  /** Trades a code for a credential. Nobody gets one that is not saved. */
  async signIn(code: string): Promise<SignedIn> {
    const madeAt = this.codes.get(code);
    // At once, so that it works for one of two that come together.
    this.codes.delete(code);
    const age = this.options.now() - (madeAt ?? NaN);
    if (madeAt === undefined || !(age >= 0 && age <= CODE_MS))
      throw new Refused(
        'NOT_SIGNED_IN',
        'This code is not valid. It works once, for 60 seconds. Get a new one.'
      );
    const credential = PREFIX + this.options.secrets.random();
    const entry = this.entry(
      'browser',
      BROWSER_SCOPES,
      this.options.secrets.digest(credential)
    );
    try {
      await this.add(entry);
    } catch (err) {
      // It was traded for nothing, so it is still good for as long as it has left.
      this.codes.set(code, madeAt);
      throw err;
    }
    const device = this.device(entry, BROWSER_SCOPES);
    this.options.onSignIn(this.describe(entry, device));
    return { credential, device };
  }

  private entry(
    client: string,
    scopes: Scope[],
    digest: string | null
  ): StoredDevice {
    return {
      id: this.options.secrets.id(),
      client,
      place: HERE,
      scopes,
      digest,
      createdAt: new Date(this.options.now()).toISOString(),
    };
  }

  private device({ id, place }: StoredDevice, scopes: Scope[]): Device {
    return {
      hubId: this.list.hubId,
      id,
      place: place === 'elsewhere' ? place : HERE,
      scopes: [...scopes],
    };
  }

  /** undefined: nobody is trusted at a place that only a newer hub knows. */
  private trusted(entry: StoredDevice): Device | undefined {
    return entry.place === HERE || entry.place === 'elsewhere'
      ? this.device(entry, entry.scopes.filter(isScope))
      : undefined;
  }

  private describe(entry: StoredDevice, device: Device): KnownDevice {
    // The file takes any text for both. What is no word of the contract is not known.
    const { client, createdAt } = KnownDevice.shape;
    return {
      ...device,
      client: client.safeParse(entry.client).data ?? 'other',
      createdAt: createdAt.safeParse(entry.createdAt).data ?? null,
    };
  }

  private add(entry: StoredDevice): Promise<void> {
    const change = this.lastChange.then(async () => {
      const next = { ...this.list, devices: [...this.list.devices, entry] };
      await this.options.save(next);
      this.list = next;
    });
    this.lastChange = change.catch(() => undefined);
    return change;
  }
}
