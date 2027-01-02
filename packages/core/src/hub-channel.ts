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
 * Anybody can take these names while no hub runs, also another user of the computer. So a hub
 * proves itself: it makes a new random text at each start, keeps it in its record, which only
 * the user can read, and sends it with every answer. An answer without it is not believed. The
 * proof is never sent to the hub, handed on, printed or logged: nothing outside of this file
 * and the channel of the hub gets to see it.
 *
 * An older `mctl` has to stop a newer hub, and the other way round. So the commands `status`
 * and `stop` and the fields of their answer stay. New fields may come, and a reader ignores
 * them.
 *
 * Only this account can use the channel, so the hub also hands out here what a client begins
 * with: see HubSecret.
 */

export type HubCommand = 'status' | 'stop';

/** What the hub hands out here. */
export type HubSecretName = 'credential' | 'code' | 'hook';

/**
 * `credential`: that of `mctl`, for `Authorization: Bearer`. It is valid until the hub stops, so
 * ask for it each time and keep it nowhere. `code`: a browser trades it once, within a minute,
 * for a credential of its own. `hook`: the one of every hook, as long as that of `mctl`, and good for
 * nothing but to report an event. A demo hub has none. Never log or print any of them.
 *
 * `apps/hook/report.js` asks for the last one by itself, and may not import this file.
 */
export type HubSecret<What extends HubSecretName> = Record<What, string> & {
  /** Of the hub that has handed it out. */
  port: number;
};

export interface HubStatus {
  phase: 'starting' | 'running' | 'stopping';
  version: string;
  kind: 'installed' | 'checkout';
  /** Its sessions are made up. Any other hub does not have this field. */
  demo?: true;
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
  /**
   * true: this hub could not use the user config when it started, so it reads one config folder of
   * each agent that it is about. An older hub does not have this field: nobody knows then.
   */
  configNotUsed?: boolean;
  /**
   * true: this hub was started with CLAUDE_CONFIG_DIR, and that folder is none of the profiles in its
   * config, so nothing there is read. An older hub does not have this field: nobody knows then.
   */
  claudeFolderNotRead?: boolean;
  /**
   * How many trials of the program for hooks this hub got: `mctl hub hooks try` looks whether it grows. A demo
   * and an older hub do not have this field: they take no event of a hook.
   */
  hookTrials?: number;
  /** What this hub found when it opened its store. An older one does not have this field. */
  store?: {
    /** Where the damaged store is that this hub replaced with an empty one. */
    replaced: string | null;
    /** Who added something to the store that this hub does not know, such as "m-control 0.6.0". */
    newerBy: string | null;
  };
}

/**
 * What a hub leaves in its state folder. A clean stop removes it. The file also has the
 * `proof`, which readHubRecord() does not give.
 */
export type HubRecord = Pick<
  HubStatus,
  'pid' | 'version' | 'root' | 'since'
> & {
  /** The user has run `mctl hub stop`, and this is what a hub left that did not end cleanly then. */
  stopAsked?: true;
};

export const hubRecordFile = (stateDir: string) =>
  path.join(stateDir, 'hub.json');
/**
 * When the user last ran `mctl hub stop`. Whatever looks after the hub compares its time before it starts one: a stop can come
 * while a start is waiting, and then no hub and no record has to be there.
 */
export const hubStopFile = (stateDir: string) =>
  path.join(stateDir, 'hub-stop.txt');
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

/**
 * How long an answer is waited for at the very least, and at the very end. A timer that is over
 * comes before the answer that has arrived meanwhile. So when this process stood still, as on a
 * busy machine, the limit alone would call a healthy hub silent.
 */
const LAST_MS = 250;

/** One connection. It always ends within `limitMs`, or within LAST_MS when that is longer. */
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
    // The second one starts when this process runs again, whatever has kept it. Node warns of a
    // negative delay, on the stderr of whoever asks.
    let timer = setTimeout(
      () => {
        timer = setTimeout(
          () => finish(line() ?? { end: 'silent', reason: 'no answer' }),
          LAST_MS
        );
      },
      Math.max(0, limitMs - LAST_MS)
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

/**
 * Somebody has the names of the hub and did not prove to be it. Use nothing of it, ask it for
 * nothing and end no process for it.
 */
export interface ForeignHub {
  outcome: 'foreign';
  /**
   * Set when it can also be a hub of this user:
   * - `older`: from before the proof. `pid` is the process that its record names, if it exists;
   * - `hanging`: it says nothing, and the system does not show whose it is;
   * - `unwritten`: its record is gone or changed, and it cannot write it again. `pid` is set on
   *   Linux, when the system shows that this process of the user has the lock. Then it is most
   *   likely the hub;
   * - `administrator`: only root can have made a channel here that this user may not open.
   *
   * null: the system shows that it is none.
   */
  orHub: {
    is: 'older' | 'hanging' | 'unwritten' | 'administrator';
    pid?: number;
  } | null;
}

type NoAnswer =
  | ForeignHub
  | { outcome: 'nobody' }
  /** Somebody has the channel and does not answer. */
  | { outcome: 'silent'; reason: string }
  /** A hub has the lock, but nobody can reach it: it has no channel, or not any more. */
  | { outcome: 'unreachable' };

export type HubAnswer = NoAnswer | { outcome: 'answered'; status: HubStatus };

export type HubSecretAnswer<What extends HubSecretName> =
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

/** How long a program may fail to prove itself: a hub can start or end at this moment. */
const DOUBT_MS = 1000;

/** What a record or an answer has as its proof. Never an empty one: two of them are equal. */
function proofOf(from: unknown): string | undefined {
  const { proof } = Object(from) as { proof?: unknown };
  return typeof proof === 'string' && proof !== '' ? proof : undefined;
}

const isProven = (answer: unknown, record: unknown) =>
  proofOf(record) !== undefined && proofOf(record) === proofOf(answer);

function withoutProof<T extends object>(from: T): Omit<T, 'proof'> {
  const copy: T & { proof?: unknown } = { ...from };
  delete copy.proof;
  return copy;
}

/** True also for a process that this user may not end. */
function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return codeOf(err) !== 'ESRCH';
  }
}

/**
 * True when the program that has the names and says nothing is a hub of this user. Linux knows
 * who has the lock. Elsewhere it has to be enough that the process of the record exists. That is
 * wrong when the hub was killed and its id was given out again: a known limit on Windows, see
 * "A silent program on Windows" in openspec/specs/cli/spec.md.
 */
function isOwnHub(stateDir: string): boolean {
  if (process.platform === 'linux')
    return findHubProcess(stateDir) !== undefined;
  const pid = readHubRecord(stateDir)?.pid;
  return pid !== undefined && isRunning(pid);
}

/** `answer` is what it said last. undefined: nothing, and `reason` is why. */
function foreign(
  stateDir: string,
  answer: { value: unknown } | undefined,
  reason?: string
): ForeignHub {
  const as = (orHub: ForeignHub['orHub']): ForeignHub => ({
    outcome: 'foreign',
    orHub,
  });
  const isLinux = process.platform === 'linux';
  if (answer === undefined) {
    // On Windows, a hub that froze before it had a record looks the same as a stranger.
    if (!isLinux) return as({ is: 'hanging' });
    return as(reason === 'EACCES' ? { is: 'administrator' } : null);
  }
  const record = readRecord(stateDir);
  // Any other record is not the one of an older hub, which writes its own.
  const old = proofOf(record) === undefined ? record : undefined;
  if (old || proofOf(answer.value) === undefined)
    return as({
      is: 'older',
      pid: old && isRunning(old.pid) ? old.pid : undefined,
    });
  const pid = findHubProcess(stateDir);
  return as(isLinux && pid === undefined ? null : { is: 'unwritten', pid });
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Sends a command to the hub of a state folder, and says after `limitMs` what came back, or a
 * moment later: the last look begins when the limit is over, and gives the hub time to answer.
 * "Nobody" is certain: then nobody has the lock either. While somebody has it, this waits for
 * the channel until the limit. With `untilClosed` it waits for the end of the connection too,
 * which is the end of the process: a hub that stops never closes it itself.
 *
 * Whoever cannot prove to be the hub gets a second more, also after the limit, and is then
 * "foreign". It has seen the command by then: so send `stop` only to a hub that has just
 * answered `status`.
 */
export const askHub = (
  stateDir: string,
  command: HubCommand,
  options: { limitMs?: number; untilClosed?: boolean } = {}
): Promise<HubAnswer> => askChannel(stateDir, { command }, options, readStatus);

/**
 * Asks the hub of a state folder for what a client begins with, once it has proven itself.
 * Each of the two questions has the limit.
 */
export async function askHubForSecret<What extends HubSecretName>(
  stateDir: string,
  what: What,
  options: { limitMs?: number } = {}
): Promise<HubSecretAnswer<What>> {
  const first = await askHub(stateDir, 'status', options);
  if (first.outcome !== 'answered') return first;
  return askChannel(stateDir, { command: what }, options, (answer) =>
    readSecret(answer, what)
  );
}

/** What a demo hub should show. */
export interface DemoFrame {
  scene: string;
  /** Without it, the first one. */
  frame?: number;
  /** The time of the frame, ISO 8601 in UTC. It may be in the future. Without it, now. */
  at?: string;
}

export type ShowDemoAnswer =
  | NoAnswer
  | { outcome: 'shown' }
  | {
      outcome: 'refused';
      /** NO_DEMO: this hub has real sessions, and was told nothing. */
      reason:
        | 'NO_DEMO'
        | 'NOT_RUNNING'
        | 'NO_SUCH_SCENE'
        | 'NO_SUCH_FRAME'
        | 'NO_SUCH_TIME';
      /** For people. */
      message?: string;
    };

/**
 * Tells the demo hub of a state folder what to show. With a frame or a time it shows exactly that,
 * and changes nothing by itself any more: so a test can say "now this session waits". With a scene
 * alone it plays that scene.
 */
export async function showDemo(
  stateDir: string,
  what: DemoFrame,
  options: { limitMs?: number } = {}
): Promise<ShowDemoAnswer> {
  const first = await askHub(stateDir, 'status', options);
  if (first.outcome !== 'answered') return first;
  if (!first.status.demo) return { outcome: 'refused', reason: 'NO_DEMO' };
  const { scene, frame, at } = what;
  const request = { command: 'demo', scene, frame, at };
  return askChannel<ShowDemoAnswer>(stateDir, request, options, readShown);
}

/** One that can sign in to the hub. */
export interface HubDevice {
  id: string;
  client: 'cli' | 'browser' | 'other';
  createdAt: string | null;
  /** When it last had a stream, to the hour. null: never. undefined: not known. */
  lastSeenAt?: string | null;
  /** How many streams it has now. */
  open: number;
  /** False for the command line. */
  removable: boolean;
}

export type HubDevicesAnswer =
  | NoAnswer
  | { outcome: 'refused'; reason: 'NOT_RUNNING' | 'UNKNOWN_COMMAND' }
  | {
      outcome: 'answered';
      status: HubStatus;
      devices: HubDevice[];
      /** How many removals are not in the file yet, and the code of the fault. */
      notWritten: { count: number; fault: string } | null;
    };

/** Asks the hub of a state folder who can sign in, once it has proven itself. */
export async function askHubForDevices(
  stateDir: string,
  options: { limitMs?: number } = {}
): Promise<HubDevicesAnswer> {
  const first = await askHub(stateDir, 'status', options);
  if (first.outcome !== 'answered') return first;
  const question = { command: 'devices' };
  return askChannel<HubDevicesAnswer>(stateDir, question, options, (answer) =>
    readDevices(answer, first.status)
  );
}

export type RemoveDeviceAnswer =
  | NoAnswer
  | {
      outcome: 'refused';
      /**
       * NO_SUCH_DEVICE also when the answer to an earlier try was lost: a question is sent again when
       * the hub hangs up.
       */
      reason:
        | 'NOT_RUNNING'
        | 'UNKNOWN_COMMAND'
        | 'NO_SUCH_DEVICE'
        | 'IS_THE_COMMAND_LINE';
    }
  | {
      outcome: 'removed';
      /** How many streams it had, which have ended. */
      streams: number;
      /**
       * null: it lasts. Otherwise the code of the fault: the device is out for as long as this hub
       * runs, and in the file still.
       */
      fault: string | null;
    };

/**
 * How long the hub may take for a removal: another program can have its file, and other changes can
 * wait for it too.
 */
const REMOVE_MS = 10_000;

/** Signs one device out, by its whole id. The answer comes when the file is written, or could not be. */
export async function removeHubDevice(
  stateDir: string,
  id: string,
  { limitMs = REMOVE_MS }: { limitMs?: number } = {}
): Promise<RemoveDeviceAnswer> {
  const first = await askHub(stateDir, 'status');
  if (first.outcome !== 'answered') return first;
  const question = { command: 'remove-device', id };
  return askChannel<RemoveDeviceAnswer>(
    stateDir,
    question,
    { limitMs },
    readRemoved
  );
}

async function askChannel<Answer>(
  stateDir: string,
  question: { command: string },
  { limitMs = 3000, untilClosed = false },
  read: (answer: object) => Answer | undefined
): Promise<Answer | NoAnswer> {
  const request = `${JSON.stringify(question)}\n`;
  const end = Date.now() + limitMs;
  let doubtEnd = 0;
  /** False when a second is over since the first doubt. */
  const mayStillProve = () => {
    doubtEnd ||= Date.now() + DOUBT_MS;
    return Date.now() < doubtEnd;
  };
  /** The last answer without the proof. After one, silence shows no hub of this user. */
  let unproven: { value: unknown } | undefined;
  const left = () => Math.max(end, doubtEnd) - Date.now();
  for (;;) {
    // Not asked after the look: this process can have stood still meanwhile, and what the look
    // has found is old then.
    const isLast = Date.now() >= end;
    const before = readRecord(stateDir);
    const attempt = await connectToChannel(
      stateDir,
      request,
      left(),
      untilClosed
    );
    if (attempt.end === 'line') {
      const value = parse(attempt.line);
      // One that stops takes its record away after its answer, so the record from before counts.
      // One that has started since then has the right one at the next look.
      if (isProven(value, before))
        return (
          read(withoutProof(value as object)) ?? {
            outcome: 'silent',
            // Never what it was: it can hold a credential.
            reason: 'an answer that is none of a hub',
          }
        );
      unproven = { value };
      if (!mayStillProve()) return foreign(stateDir, unproven);
    } else if (
      attempt.end === 'nobody' &&
      !(await isHubLockHeld(stateDir, left()))
    ) {
      return { outcome: 'nobody' };
    } else if (attempt.end === 'silent' || isLast) {
      if (!unproven && isOwnHub(stateDir)) {
        if (attempt.end === 'silent')
          return { outcome: 'silent', reason: attempt.reason };
        return attempt.end === 'nobody'
          ? { outcome: 'unreachable' }
          : { outcome: 'silent', reason: 'the connection was closed' };
      }
      if (!mayStillProve())
        return foreign(
          stateDir,
          unproven,
          attempt.end === 'silent' ? attempt.reason : undefined
        );
    }
    // It starts, or it ended between our two steps. The next look says which.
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

function readStatus(answer: object): HubAnswer | undefined {
  const status = answer as HubStatus;
  return typeof status.phase === 'string' && Number.isInteger(status.pid)
    ? { outcome: 'answered', status }
    : undefined;
}

function readSecret<What extends HubSecretName>(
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

function readShown(answer: object): ShowDemoAnswer | undefined {
  const { shown, error, message } = answer as {
    shown?: unknown;
    error?: 'NO_SUCH_SCENE';
    message?: string;
  };
  if (shown === true) return { outcome: 'shown' };
  return typeof error === 'string'
    ? { outcome: 'refused', reason: error, message }
    : undefined;
}

function readDevices(
  answer: object,
  status: HubStatus
): HubDevicesAnswer | undefined {
  const { devices, notWritten, error } = answer as {
    devices?: HubDevice[];
    notWritten?: { count: number; fault: string } | null;
    error?: unknown;
  };
  if (error === 'NOT_RUNNING' || error === 'UNKNOWN_COMMAND')
    return { outcome: 'refused', reason: error };
  const isRight =
    Array.isArray(devices) &&
    devices.every(
      (device) =>
        typeof device?.id === 'string' && typeof device.removable === 'boolean'
    );
  return isRight
    ? { outcome: 'answered', status, devices, notWritten: notWritten ?? null }
    : undefined;
}

function readRemoved(answer: object): RemoveDeviceAnswer | undefined {
  const { removed, streams, written, fault, error } = answer as {
    removed?: unknown;
    streams?: unknown;
    written?: unknown;
    fault?: unknown;
    error?: 'NO_SUCH_DEVICE';
  };
  if (typeof error === 'string') return { outcome: 'refused', reason: error };
  if (typeof removed !== 'string') return undefined;
  return {
    outcome: 'removed',
    streams: Number(streams) || 0,
    // Only a clear yes is one.
    fault: written === true ? null : String(fault ?? 'unknown'),
  };
}

/** The record in a state folder, or undefined when there is none that can be read. */
export function readHubRecord(stateDir: string): HubRecord | undefined {
  const record = readRecord(stateDir);
  return record && withoutProof(record);
}

/** Before the hub is ended, so that nothing takes its end for a crash. Without a state folder no hub ever ran. */
export function noteHubStop(stateDir: string): void {
  if (!fs.existsSync(stateDir)) return;
  fs.writeFileSync(hubStopFile(stateDir), `${new Date().toISOString()}\n`);
}

/**
 * Writes into the record that a hub left that the user wants none. Without it, whatever looks after the hub takes what a stop by
 * force leaves for a crash. Only while no hub runs: one that runs writes its record again.
 */
export function markHubStopped(stateDir: string): void {
  const record = readRecord(stateDir);
  if (record === undefined || record.stopAsked) return;
  const content = JSON.stringify({ ...record, stopAsked: true });
  fs.writeFileSync(hubRecordFile(stateDir), content, { mode: 0o600 });
}

function readRecord(
  stateDir: string
): (HubRecord & { proof?: unknown }) | undefined {
  try {
    const record = JSON.parse(
      fs.readFileSync(hubRecordFile(stateDir), 'utf-8')
    ) as HubRecord | null;
    return Number.isInteger(record?.pid) && (record as HubRecord).pid > 0
      ? (record as HubRecord)
      : undefined;
  } catch {
    // The same as a hub that has none: then nobody is believed, and nothing is ended.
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
