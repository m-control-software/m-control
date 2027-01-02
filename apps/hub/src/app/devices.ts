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
  /** When it last had a stream, to the hour and on the right day. null: never. Not there: nobody knows. */
  lastSeenAt?: unknown;
  [more: string]: unknown;
}

export interface DeviceList {
  formatVersion: 1;
  hubId: string;
  devices: StoredDevice[];
  [more: string]: unknown;
}

/** One entry of the file, for the user. Nothing in it is a text of the file. */
export interface ListedDevice extends Pick<
  KnownDevice,
  'id' | 'client' | 'createdAt'
> {
  /** undefined: nobody knows, as for one that an older hub has added. */
  lastSeenAt: string | null | undefined;
  removable: boolean;
}

export interface RemovedDevice extends Omit<KnownDevice, 'place'> {
  place: KnownDevice['place'] | 'unknown';
}
export interface Removal {
  device: RemovedDevice;
  /**
   * Settles when the first try to write the file is over, and never rejects. null: the device is not
   * in the file any more. Otherwise the code of the fault: it is out for as long as this hub runs.
   */
  written: Promise<string | null>;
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
  /**
   * The file could not be written, and the hub goes on. It is called once for one fault, however
   * often the hub tries again.
   */
  onNotSaved(fault: unknown): void;
}

/** For people and for scanners that look for secrets. A client reads nothing from it. */
const PREFIX = 'mctl_';
const CODE_MS = 60_000;
export const MAX_CODES = 8;
/**
 * How exact "last here" is. Each browser that comes back costs one write in this time at most, and one
 * more on a new day, because the day is what `mctl` shows.
 */
const SEEN_MS = 60 * 60 * 1000;
/** On this machine, as `mctl` shows it. */
const isSameDay = (a: number, b: number) =>
  new Date(a).toDateString() === new Date(b).toDateString();

const HERE = 'this-machine';
/**
 * Neither `approve` nor `control`: an agent with a shell could then approve its own request
 * with `mctl`, or start a session that asks nobody.
 */
const CLI_SCOPES: Scope[] = ['status', 'content'];
/** It reads nothing, and what it may report is the word of a stranger. */
const HOOK_SCOPES: Scope[] = ['ingest'];
const BROWSER_SCOPES: Scope[] = [
  'status',
  'content',
  'approve',
  'control',
  'admin',
];

type Change = (list: DeviceList) => DeviceList;
const unchanged: Change = (list) => list;
const adding =
  (entry: StoredDevice): Change =>
  (list) => ({ ...list, devices: [...list.devices, entry] });
/** Every entry with this id, but never the command line. */
const without =
  (id: string): Change =>
  (list) => ({
    ...list,
    devices: list.devices.filter(
      (entry) => entry.id !== id || isCommandLine(entry)
    ),
  });

const codeOf = (fault: unknown) =>
  String((fault as { code?: unknown } | undefined)?.code ?? 'unknown');
/**
 * The one of `mctl`. Its credential is in no file, so it has no digest. An entry that calls itself `cli`
 * and has one is a credential like any other: somebody holds it, and it can be removed.
 */
const isCommandLine = ({ client, digest }: StoredDevice) =>
  client === 'cli' && digest === null;
const isScope = (word: string): word is Scope =>
  (Scope.options as string[]).includes(word);

/**
 * The list in memory is what counts, and the file follows it.
 *
 * **It changes only by one change, applied to what is there at that moment.** It is never set to
 * what was written: a device that was removed during that write would be back, here and with the next
 * write in the file too, and nobody would see it.
 */
export class Devices {
  /** What `mctl` gets over the local channel. It ends with this hub and is in no file. */
  readonly cliCredential: string;
  private readonly cliDigest: string;
  /**
   * The same for the hooks, all of them. It is no entry of the list: nobody can take it out, and it ends
   * with this hub.
   */
  readonly hookCredential: string;
  private readonly hookDigest: string;
  private readonly hookId: string;
  /** The codes that are open, the oldest first, and when each was made. */
  private readonly codes = new Map<string, number>();
  /** One write after the other, each with the list of its moment. */
  private lastWrite: Promise<unknown> = Promise.resolve();
  /** The ids that were removed here, and can still be in the file. */
  private readonly unwritten = new Set<string>();
  /** The code of the fault of the last write. null: it worked. */
  private fault: string | null = null;

  private constructor(
    private list: DeviceList,
    private readonly options: DevicesOptions
  ) {
    const { secrets } = options;
    this.cliCredential = PREFIX + secrets.random();
    this.cliDigest = secrets.digest(this.cliCredential);
    this.hookCredential = PREFIX + secrets.random();
    this.hookDigest = secrets.digest(this.hookCredential);
    this.hookId = secrets.id();
  }

  static async open(options: DevicesOptions): Promise<Devices> {
    const { secrets } = options;
    const list = options.list ?? {
      formatVersion: 1,
      hubId: secrets.id(),
      devices: [],
    };
    const devices = new Devices(list, options);
    if (!list.devices.some(isCommandLine)) {
      // An entry of its own, so that its id stays the same from one hub to the next.
      const cli = devices.entry('cli', CLI_SCOPES, null);
      try {
        await devices.write(adding(cli));
      } catch {
        // Only who signs in now would be lost, and the sign-in finds that out by itself.
        devices.list = adding(cli)(devices.list);
      }
    }
    return devices;
  }

  get hubId(): string {
    return this.list.hubId;
  }

  /** The one of `mctl`, also when another entry of the file has the id of the command line. */
  isOfCommandLine(credential: string): boolean {
    return this.options.secrets.digest(credential) === this.cliDigest;
  }

  /** The device that a credential belongs to. */
  find(credential: string): Device | undefined {
    if (this.isOfCommandLine(credential)) {
      const cli = this.list.devices.find(isCommandLine);
      // What the file says about it does not count.
      return cli && this.device(cli, CLI_SCOPES);
    }
    const digest = this.options.secrets.digest(credential);
    if (digest === this.hookDigest)
      return {
        hubId: this.list.hubId,
        id: this.hookId,
        place: HERE,
        scopes: [...HOOK_SCOPES],
      };
    const found = this.list.devices.find((entry) => entry.digest === digest);
    return found && this.trusted(found);
  }

  /** Every device that can sign in, for who may see them. */
  known(): KnownDevice[] {
    return this.list.devices.flatMap((entry) => {
      const device = isCommandLine(entry)
        ? this.device(entry, CLI_SCOPES)
        : this.trusted(entry);
      return device ? this.describe(entry, device) : [];
    });
  }

  /** Every entry of the file, also one that this hub does not trust. */
  all(): ListedDevice[] {
    const { createdAt } = KnownDevice.shape;
    return this.list.devices.map((entry) => {
      const known = this.describe(entry, this.device(entry, []));
      const isKnown = isCommandLine(entry) || this.trusted(entry) !== undefined;
      return {
        id: entry.id,
        client: isKnown ? known.client : 'other',
        createdAt: known.createdAt,
        lastSeenAt: createdAt.safeParse(entry.lastSeenAt).data,
        removable: !isCommandLine(entry),
      };
    });
  }

  /** How many removals are not in the file, and why. null: all of them are, or the first try runs. */
  get notWritten(): { count: number; fault: string } | null {
    const { fault, unwritten } = this;
    return fault !== null && unwritten.size > 0
      ? { count: unwritten.size, fault }
      : null;
  }

  /**
   * Takes a device out. When this returns, its credential is refused, whatever becomes of the file.
   * Somebody can have written two entries with one id: then both go, and the credentials of both.
   * Who ends its streams is compose().
   */
  remove(id: string): Removal | 'NO_SUCH_DEVICE' | 'IS_THE_COMMAND_LINE' {
    const entries = this.list.devices.filter((entry) => entry.id === id);
    if (entries.length === 0) return 'NO_SUCH_DEVICE';
    const entry = entries.find((one) => !isCommandLine(one));
    if (entry === undefined) return 'IS_THE_COMMAND_LINE';
    const trusted = this.trusted(entry);
    const known = this.describe(entry, trusted ?? this.device(entry, []));
    const device: RemovedDevice = trusted
      ? known
      : { ...known, client: 'other', place: 'unknown' };
    this.list = without(id)(this.list);
    this.unwritten.add(id);
    return { device, written: this.writeNow() };
  }

  /** Tries again to write the removals that are not in the file. Without one it does nothing. */
  async writeAgain(): Promise<void> {
    if (this.unwritten.size === 0) return;
    // It can be the first try of one of them.
    await this.lastWrite;
    if (this.unwritten.size > 0) await this.writeNow();
  }

  /** These devices have a stream, now or until now. It is written only when what is noted is too old. */
  seen(ids: Iterable<string>): void {
    const now = this.options.now();
    const here = new Set(ids);
    const isDue = ({ id, lastSeenAt }: StoredDevice) => {
      const last = Date.parse(String(lastSeenAt));
      const age = now - last;
      // Also when it is no time, or one that has not been yet.
      const isGood = age >= 0 && age < SEEN_MS && isSameDay(last, now);
      return here.has(id) && !isGood;
    };
    if (!this.list.devices.some(isDue)) return;
    const lastSeenAt = new Date(now).toISOString();
    this.list = {
      ...this.list,
      devices: this.list.devices.map((entry) =>
        isDue(entry) ? { ...entry, lastSeenAt } : entry
      ),
    };
    void this.writeNow();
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
      await this.write(adding(entry));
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
      lastSeenAt: null,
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

  /**
   * Writes the list with one change, and makes that change here when it is on the disk. When it
   * rejects, the old file is still there and nothing has changed.
   */
  private write(change: Change): Promise<void> {
    const turn = this.lastWrite.then(async () => {
      const covered = [...this.unwritten];
      try {
        await this.options.save(change(this.list));
      } catch (err) {
        const code = codeOf(err);
        if (code !== this.fault) this.options.onNotSaved(err);
        this.fault = code;
        throw err;
      }
      this.fault = null;
      // To what is there now, which can be another list than the one that was written.
      this.list = change(this.list);
      // One that was removed meanwhile is still in the file.
      for (const id of covered) this.unwritten.delete(id);
    });
    this.lastWrite = turn.catch(() => undefined);
    return turn;
  }

  /** Writes the list as it is. Gives the code of the fault, or null. */
  private writeNow(): Promise<string | null> {
    return this.write(unchanged).then(() => null, codeOf);
  }
}
