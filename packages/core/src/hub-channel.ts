import { createHash } from 'crypto';
import * as fs from 'fs';
import * as net from 'net';
import * as path from 'path';

/**
 * How `mctl` finds the hub of a state folder, asks it what it does, and stops it. This
 * is a channel of the operating system and not HTTP, so no website can reach it.
 *
 * A hub holds three names, and the system frees them with its process, however it ends:
 *
 * - the lock: whoever has it is the one hub of this folder;
 * - the channel, for the commands: a pipe on Windows, elsewhere the file `hub.sock`,
 *   because only a file has permissions. A killed hub leaves the file, and nobody answers
 *   on it then;
 * - its process: it proves that a process id from a file is still that hub.
 *
 * An older `mctl` has to stop a newer hub, and the other way round. So the commands `status`
 * and `stop` and the fields of their answer stay. New fields may come, and a reader ignores
 * them.
 *
 * Only this account can use the channel, so the hub also hands out here what a client begins
 * with: see HubSecret.
 */

export type HubCommand = 'status' | 'stop';

/**
 * `credential`: that of `mctl`, for `Authorization: Bearer`. It is valid until the hub stops, so
 * ask for it each time and keep it nowhere. `code`: a browser trades it once, within a minute,
 * for a credential of its own. Never log or print either of them.
 */
export type HubSecret<What extends 'credential' | 'code'> = Record<
  What,
  string
> & {
  /** Of the hub that has handed it out. */
  port: number;
};

export interface HubStatus {
  phase: 'starting' | 'running' | 'stopping';
  version: string;
  kind: 'installed' | 'checkout';
  /** The folder of the copy that it belongs to. */
  root: string;
  pid: number;
  /** null: not listening yet. */
  port: number | null;
  since: string;
  /** The code of the error when the log cannot be written. */
  logFault: string | null;
  /**
   * Where the list of devices is that this hub found damaged when it started. Every browser has
   * to sign in again then. An older hub does not have this field, nor the next one.
   */
  lostDevices?: string | null;
  /**
   * The code of the error when that list could not be opened at the start. It is as it was, and
   * nobody can sign in until the hub is started again.
   */
  devicesFault?: string | null;
  /** What this hub found when it opened its store. An older one does not have this field. */
  store?: {
    /** Where the damaged store is that this hub replaced with an empty one. */
    replaced: string | null;
    /** The version that added something to the store that this hub does not know. */
    newerBy: string | null;
  };
}

/** What a hub leaves in its state folder. A clean stop removes it. */
export type HubRecord = Pick<HubStatus, 'pid' | 'version' | 'root' | 'since'>;

export const hubRecordFile = (stateDir: string) =>
  path.join(stateDir, 'hub.json');
/** Who may use the hub, without a credential in it. */
export const hubDevicesFile = (stateDir: string) =>
  path.join(stateDir, 'devices.json');
export const hubLogFile = (stateDir: string) =>
  path.join(stateDir, 'logs', 'hub.log');
/** What Node itself says when the hub cannot start or dies. */
export const hubStderrFile = (stateDir: string) =>
  path.join(stateDir, 'logs', 'hub.stderr.log');

/** The one real path of a folder, also when it is gone or was never there. */
function realPath(folder: string): string {
  let there = path.resolve(folder);
  let rest = '';
  while (!fs.existsSync(there) && path.dirname(there) !== there) {
    rest = path.join(path.basename(there), rest);
    there = path.dirname(there);
  }
  return path.join(fs.realpathSync.native(there), rest);
}

/**
 * A name that the system frees with the process that listens on it. A home can be spelled in
 * several ways, and only its real path is one name. Undefined where there is no such thing
 * (macOS).
 */
function systemName(stateDir: string, what: string): string | undefined {
  const windows = process.platform === 'win32';
  if (!windows && process.platform !== 'linux') return undefined;
  // Without a slash at the end, which path.join() can leave.
  const real = path.resolve(realPath(stateDir));
  const hash = createHash('sha256')
    .update(windows ? real.toLowerCase() : real)
    .digest('hex')
    .slice(0, 32);
  const name = `m-control-hub-${hash}-${what}`;
  return windows ? `\\\\.\\pipe\\${name}` : `\0${name}`;
}

export const hubLockName = (stateDir: string) => systemName(stateDir, 'lock');
export const hubProcessName = (stateDir: string, pid: number) =>
  systemName(stateDir, `process-${pid}`);

/**
 * The address of the channel, for `listen` and for `connect`. Call `close` when it is no
 * longer used. Linux takes no socket path above about 108 bytes, and a home can be longer:
 * so the path goes through a handle of the folder.
 */
export function openHubChannel(stateDir: string): {
  address: string;
  close(): void;
} {
  if (process.platform === 'win32') {
    const address = systemName(stateDir, 'channel') as string;
    return { address, close: () => undefined };
  }
  if (process.platform !== 'linux') {
    return {
      address: path.join(stateDir, 'hub.sock'),
      close: () => undefined,
    };
  }
  const handle = fs.openSync(stateDir, fs.constants.O_DIRECTORY);
  return {
    address: `/proc/self/fd/${handle}/hub.sock`,
    close: () => fs.closeSync(handle),
  };
}

/** The errors that say: nobody listens there. Any other one means that somebody may. */
const NOBODY = ['ENOENT', 'ENOTDIR', 'ECONNREFUSED'];
const codeOf = (err: unknown) =>
  (err as NodeJS.ErrnoException).code ?? String(err);

type End =
  /** Nobody listens. */
  | { end: 'nobody' }
  /** The other side closed without an answer, as a hub does that ends. */
  | { end: 'closed' }
  | { end: 'silent'; reason: string }
  | { end: 'line'; line: string };
type Attempt = End & { connected: boolean };

/** One connection. It always ends within `limitMs`. */
function connectOnce(
  address: string,
  request: string,
  limitMs: number,
  untilClosed: boolean
): Promise<Attempt> {
  return new Promise((resolve) => {
    let received = '';
    let connected = false;
    const socket = net.connect(address);
    const finish = (result: End) => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ ...result, connected });
    };
    const line = (): End | undefined => {
      const end = received.indexOf('\n');
      return end < 0
        ? undefined
        : { end: 'line', line: received.slice(0, end) };
    };
    const timer = setTimeout(
      () => finish(line() ?? { end: 'silent', reason: 'no answer' }),
      limitMs
    );
    socket.on('connect', () => {
      connected = true;
      socket.write(request);
    });
    socket.on('data', (chunk) => {
      received += chunk;
      const answer = untilClosed ? undefined : line();
      if (answer) finish(answer);
    });
    // After an answer it is only the end of the hub.
    socket.on('error', (err) => {
      const code = codeOf(err);
      if (NOBODY.includes(code)) finish({ end: 'nobody' });
      else if (code === 'ECONNRESET' || code === 'EPIPE')
        finish(line() ?? { end: 'closed' });
      else finish({ end: 'silent', reason: code });
    });
    socket.on('close', () => finish(line() ?? { end: 'closed' }));
  });
}

type NoAnswer =
  | { outcome: 'nobody' }
  /** Somebody has the channel and does not answer. */
  | { outcome: 'silent'; reason: string }
  /** A hub has the lock, but nobody can reach it: it has no channel, or not any more. */
  | { outcome: 'unreachable' };

export type HubAnswer = NoAnswer | { outcome: 'answered'; status: HubStatus };

export type HubSecretAnswer<What extends 'credential' | 'code'> =
  | NoAnswer
  /** NOT_RUNNING: it starts or stops. UNKNOWN_COMMAND: it is older than this command. */
  | { outcome: 'refused'; reason: 'NOT_RUNNING' | 'UNKNOWN_COMMAND' }
  | { outcome: 'answered'; secret: HubSecret<What> };

/**
 * True unless it is certain that nobody has the lock. For a moment, a healthy hub has the
 * lock and no channel: when it starts, and when it ends.
 */
export async function isHubLockHeld(
  stateDir: string,
  limitMs = 1000
): Promise<boolean> {
  const name = hubLockName(stateDir);
  if (name === undefined) return false;
  return (await connectOnce(name, '', limitMs, true)).end !== 'nobody';
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends a command to the hub of a state folder, and says after `limitMs` at the latest what
 * came back. "Nobody" is certain: then nobody has the lock either. While somebody has it, this
 * waits for the channel until the limit. With `untilClosed` it waits for the end of the connection too, which is the end
 * of the process: a hub that stops never closes it itself.
 */
export const askHub = (
  stateDir: string,
  command: HubCommand,
  options: { limitMs?: number; untilClosed?: boolean } = {}
): Promise<HubAnswer> => askChannel(stateDir, command, options, readStatus);

/** Asks the hub of a state folder for what a client begins with. */
export const askHubForSecret = <What extends 'credential' | 'code'>(
  stateDir: string,
  what: What,
  options: { limitMs?: number } = {}
): Promise<HubSecretAnswer<What>> =>
  askChannel(stateDir, what, options, (answer) => readSecret(answer, what));

async function askChannel<Answer>(
  stateDir: string,
  command: string,
  { limitMs = 3000, untilClosed = false },
  read: (answer: unknown) => Answer | undefined
): Promise<Answer | NoAnswer> {
  const request = `${JSON.stringify({ command })}\n`;
  const end = Date.now() + limitMs;
  const left = () => Math.max(1, end - Date.now());
  for (;;) {
    const attempt = await connectToChannel(
      stateDir,
      request,
      left(),
      untilClosed
    );
    if (attempt.end === 'silent')
      return { outcome: 'silent', reason: attempt.reason };
    if (attempt.end === 'line')
      return (
        read(parse(attempt.line)) ?? {
          outcome: 'silent',
          // Never what it was: it can hold a credential.
          reason: 'an answer that is none of a hub',
        }
      );
    if (
      attempt.end === 'nobody' &&
      !(await isHubLockHeld(stateDir, Math.max(250, left())))
    )
      return { outcome: 'nobody' };
    // It starts, or it ended between our two steps. The next look says which.
    if (Date.now() >= end) {
      return attempt.end === 'nobody'
        ? { outcome: 'unreachable' }
        : { outcome: 'silent', reason: 'the connection was closed' };
    }
    await pause(20);
  }
}

/** One connection to the channel. A folder that is not there has none. */
async function connectToChannel(
  stateDir: string,
  request: string,
  limitMs: number,
  untilClosed: boolean
): Promise<Attempt> {
  if (!fs.existsSync(stateDir)) return { end: 'nobody', connected: false };
  const channel = openHubChannel(stateDir);
  try {
    return await connectOnce(channel.address, request, limitMs, untilClosed);
  } finally {
    channel.close();
  }
}

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    // The same as an answer that makes no sense.
    return undefined;
  }
}

function readStatus(answer: unknown): HubAnswer | undefined {
  const status = answer as HubStatus | null | undefined;
  return typeof status?.phase === 'string' && Number.isInteger(status.pid)
    ? { outcome: 'answered', status }
    : undefined;
}

function readSecret<What extends 'credential' | 'code'>(
  answer: unknown,
  what: What
): HubSecretAnswer<What> | undefined {
  const { [what]: secret, port, error } = Object(answer);
  if (error === 'NOT_RUNNING' || error === 'UNKNOWN_COMMAND')
    return { outcome: 'refused', reason: error };
  if (typeof secret !== 'string' || secret === '') return undefined;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return undefined;
  return {
    outcome: 'answered',
    secret: { [what]: secret, port } as HubSecret<What>,
  };
}

/** The record in a state folder, or undefined when there is none that can be read. */
export function readHubRecord(stateDir: string): HubRecord | undefined {
  try {
    const record = JSON.parse(
      fs.readFileSync(hubRecordFile(stateDir), 'utf-8')
    ) as HubRecord | null;
    return Number.isInteger(record?.pid) && (record as HubRecord).pid > 0
      ? (record as HubRecord)
      : undefined;
  } catch {
    // Nothing depends on it alone: see isHubProcess().
    return undefined;
  }
}

/**
 * True when the process `pid` is, right now, the hub of this state folder. A hung hub proves
 * it too: the system accepts the connection. False also when it cannot be told, so that
 * nobody ends a process that has got the id of an old hub.
 */
export async function isHubProcess(
  stateDir: string,
  pid: number,
  limitMs = 1000
): Promise<boolean> {
  const name = hubProcessName(stateDir, pid);
  if (name === undefined) return false;
  const attempt = await connectOnce(name, '', limitMs, true);
  // Not "anything but nobody": a slow machine must not look like a proof.
  return attempt.connected;
}

/**
 * The id of the process that has the lock of a state folder, as Linux knows it. For a hub that
 * says nothing and left no record, or an old one. Undefined on other systems, and when the
 * process belongs to somebody else.
 */
export function findHubProcess(stateDir: string): number | undefined {
  const name = hubLockName(stateDir);
  if (process.platform !== 'linux' || name === undefined) return undefined;
  // Num RefCount Protocol Flags Type St Inode Path. An abstract name begins with @ there.
  // 00010000: it listens. The connections to it have the same name.
  const line = fs
    .readFileSync('/proc/net/unix', 'utf-8')
    .split('\n')
    .map((text) => text.trim().split(/\s+/))
    .find(
      ([, , , flags, , , , at]) =>
        at === `@${name.slice(1)}` && flags === '00010000'
    );
  if (line === undefined) return undefined;
  const socket = `socket:[${line[6]}]`;
  const holds = (pid: string) => {
    try {
      const folder = `/proc/${pid}/fd`;
      return fs
        .readdirSync(folder)
        .some((fd) => linkOf(path.join(folder, fd)) === socket);
    } catch {
      // It has ended, or it belongs to another user.
      return false;
    }
  };
  const pid = fs
    .readdirSync('/proc')
    .find((id) => /^\d+$/.test(id) && holds(id));
  return pid === undefined ? undefined : Number(pid);
}

function linkOf(file: string): string | undefined {
  try {
    return fs.readlinkSync(file);
  } catch {
    // Closed meanwhile.
    return undefined;
  }
}
