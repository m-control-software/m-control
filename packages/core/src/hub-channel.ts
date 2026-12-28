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
 * An older `mctl` has to stop a newer hub, and the other way round. So the two commands
 * and the fields of the answer stay. New fields may come, and a reader ignores them.
 */

export type HubCommand = 'status' | 'stop';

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
}

/** What a hub leaves in its state folder. A clean stop removes it. */
export type HubRecord = Pick<HubStatus, 'pid' | 'version' | 'root' | 'since'>;

export const hubRecordFile = (stateDir: string) =>
  path.join(stateDir, 'hub.json');
export const hubLogFile = (stateDir: string) =>
  path.join(stateDir, 'logs', 'hub.log');
/** What Node itself says when the hub cannot start or dies. */
export const hubStderrFile = (stateDir: string) =>
  path.join(stateDir, 'logs', 'hub.stderr.log');

/**
 * A name that the system frees with the process that listens on it. The folder has to
 * exist: a home can be spelled in several ways, and only its real path is one name.
 * Undefined where there is no such thing (macOS).
 */
function systemName(stateDir: string, what: string): string | undefined {
  const windows = process.platform === 'win32';
  if (!windows && process.platform !== 'linux') return undefined;
  const real = fs.realpathSync.native(stateDir);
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

export type HubAnswer =
  | { outcome: 'nobody' }
  /** Somebody has the channel and does not answer. */
  | { outcome: 'silent'; reason: string }
  | { outcome: 'answered'; status: HubStatus };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends a command to the hub of a state folder, and says after `limitMs` at the latest what
 * came back. With `untilClosed` it waits for the end of the connection too, which is the end
 * of the process: a hub that stops never closes it itself.
 */
export async function askHub(
  stateDir: string,
  command: HubCommand,
  { limitMs = 3000, untilClosed = false } = {}
): Promise<HubAnswer> {
  if (!fs.existsSync(stateDir)) return { outcome: 'nobody' };
  const channel = openHubChannel(stateDir);
  try {
    const end = Date.now() + limitMs;
    for (;;) {
      const attempt = await connectOnce(
        channel.address,
        `${JSON.stringify({ command })}\n`,
        Math.max(1, end - Date.now()),
        untilClosed
      );
      if (attempt.end === 'nobody') return { outcome: 'nobody' };
      if (attempt.end === 'silent')
        return { outcome: 'silent', reason: attempt.reason };
      if (attempt.end === 'line') return readAnswer(attempt.line);
      // It ended between our two steps. The next look says whether somebody is there.
      if (Date.now() >= end)
        return { outcome: 'silent', reason: 'the connection was closed' };
      await pause(20);
    }
  } finally {
    channel.close();
  }
}

function readAnswer(line: string): HubAnswer {
  try {
    const status = JSON.parse(line) as HubStatus | null;
    if (typeof status?.phase === 'string' && Number.isInteger(status.pid))
      return { outcome: 'answered', status };
  } catch {
    // The same as an answer that makes no sense.
  }
  return { outcome: 'silent', reason: 'an answer that is none of a hub' };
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
  if (!fs.existsSync(stateDir)) return false;
  const name = hubProcessName(stateDir, pid);
  if (name === undefined) return false;
  const attempt = await connectOnce(name, '', limitMs, true);
  // Not "anything but nobody": a slow machine must not look like a proof.
  return attempt.connected;
}
