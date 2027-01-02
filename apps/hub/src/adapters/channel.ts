import {
  HubRecord,
  HubSecret,
  HubStatus,
  hubLockName,
  hubProcessName,
  hubRecordFile,
  openHubChannel,
} from '@m-control/core';
import { randomBytes } from 'crypto';
import * as fs from 'fs';
import * as net from 'net';

/** A command is a few words. Whoever sends more, or nothing, gets hung up on. */
const MAX_REQUEST = 1024;
const REQUEST_MS = 2000;

/** Listens with rights for this user only. Rejects when somebody has the name. */
function listen(
  name: string,
  onConnection: (socket: net.Socket) => void
): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    const server = net.createServer(onConnection);
    server.once('error', reject);
    // The file of the channel is made in this call, so there is no moment in which
    // somebody else may use it. Windows knows no such mask: there only this account and
    // administrators can write to a pipe.
    const mask = process.umask(0o177);
    try {
      server.listen(name, () => resolve(server));
    } finally {
      process.umask(mask);
    }
  });
}

const isTaken = (err: unknown) =>
  (err as NodeJS.ErrnoException).code === 'EADDRINUSE';

/** A name that only says that somebody has it. */
async function hold(name: string | undefined): Promise<boolean> {
  if (name === undefined) return true;
  try {
    await listen(name, (socket) => {
      socket.on('error', () => undefined);
      socket.destroy();
    });
    return true;
  } catch (err) {
    if (isTaken(err)) return false;
    throw err;
  }
}

/** True when somebody answers on the channel. */
const isAnswered = (address: string) =>
  new Promise<boolean>((resolve) => {
    const socket = net.connect(address);
    const finish = (answered: boolean) => {
      socket.destroy();
      resolve(answered);
    };
    socket.once('connect', () => finish(true));
    socket.once('error', () => finish(false));
  });

/**
 * The record with the proof of this hub (see hub-channel.ts in core). `mctl` believes only an
 * answer with the proof that is in the file, and without one nobody can stop this hub on
 * Windows. So it is written again when somebody has deleted or changed it.
 */
function keepRecord(stateDir: string, record: HubRecord) {
  const file = hubRecordFile(stateDir);
  const proof = randomBytes(32).toString('base64url');
  const content = JSON.stringify({ ...record, proof });
  let isCleared = false;
  let isFaulty = false;
  const isThere = (): boolean => {
    try {
      return fs.readFileSync(file, 'utf-8') === content;
    } catch {
      // Gone, or not readable. When it cannot be written either, that is said.
      return false;
    }
  };
  return {
    proof,
    write() {
      // The mode counts only for a new file, and an old one can have any.
      if (process.platform !== 'win32' && fs.existsSync(file))
        fs.chmodSync(file, 0o600);
      fs.writeFileSync(file, content, { mode: 0o600 });
    },
    /** Before each answer. A fault is told once, until the record is there again. */
    keep(onFault: (err: unknown) => void) {
      try {
        if (!isCleared && !isThere()) this.write();
        isFaulty = false;
      } catch (err) {
        if (!isFaulty) onFault(err);
        isFaulty = true;
      }
    },
    clear() {
      isCleared = true;
      fs.rmSync(file, { force: true });
    },
  };
}
type KeptRecord = ReturnType<typeof keepRecord>;

/** What a client gets back, and what else has to happen. */
export interface Commands {
  status(): HubStatus;
  /**
   * The first credential of a client: for `mctl` its own, and for a browser a code to trade.
   * Whoever may use this channel is the user, so nothing else is asked. undefined: not now.
   */
  credential(): HubSecret<'credential'> | undefined;
  code(): HubSecret<'code'> | undefined;
  /** That of the hooks. A demo hub does not have it, and answers as to a word that it does not know. */
  hook?(): HubSecret<'hook'> | undefined;
  /**
   * What a demo hub should show, with the whole request. Any other hub does not have it, and answers
   * as to a word that it does not know. undefined: not now.
   */
  demo?(request: Record<string, unknown>): object | undefined;
  /** Who can sign in. undefined: not now. */
  devices(): object | undefined;
  /** Signs one device out. The answer comes when the file is written, or could not be. */
  removeDevice(id: unknown): Promise<object> | undefined;
  /** Called when the answer is sent. The connection stays open until the process ends. */
  stop(): void;
  /** Called when the record was gone and cannot be written again. */
  recordFault(err: unknown): void;
}

type Request = Record<string, unknown> & { command?: unknown };

function answerTo(
  request: Request,
  commands: Commands
): object | Promise<object> {
  switch (request.command) {
    case 'status':
      return commands.status();
    case 'credential':
    case 'code':
      return commands[request.command]() ?? { error: 'NOT_RUNNING' };
    case 'hook':
      if (!commands.hook) return { error: 'UNKNOWN_COMMAND' };
      return commands.hook() ?? { error: 'NOT_RUNNING' };
    case 'demo':
      if (!commands.demo) return { error: 'UNKNOWN_COMMAND' };
      return commands.demo(request) ?? { error: 'NOT_RUNNING' };
    case 'devices':
      return commands.devices() ?? { error: 'NOT_RUNNING' };
    case 'remove-device':
      return commands.removeDevice(request.id) ?? { error: 'NOT_RUNNING' };
    default:
      return { error: 'UNKNOWN_COMMAND' };
  }
}

function serve(
  socket: net.Socket,
  commands: Commands,
  record: KeptRecord
): void {
  let received = '';
  // A client that leaves early is no fault of the hub.
  socket.on('error', () => socket.destroy());
  const timer = setTimeout(() => socket.destroy(), REQUEST_MS);
  socket.on('close', () => clearTimeout(timer));
  const say = (content: object, then?: () => void) => {
    record.keep((err) => commands.recordFault(err));
    const { proof } = record;
    socket.write(`${JSON.stringify({ ...content, proof })}\n`, then);
  };
  const onData = (chunk: Buffer) => {
    received += chunk;
    const end = received.indexOf('\n');
    if (end < 0) {
      if (received.length > MAX_REQUEST) socket.destroy();
      return;
    }
    socket.off('data', onData);
    let request: Request = {};
    try {
      request = Object(JSON.parse(received.slice(0, end))) as Request;
    } catch {
      // The same as a command that does not exist.
    }
    if (request.command === 'stop') {
      clearTimeout(timer);
      // Read on, so that the end of the client is noticed.
      socket.resume();
      // The callback comes also when the client is gone: the command counts.
      say({ ...commands.status(), phase: 'stopping' }, () => commands.stop());
      return;
    }
    const answer = answerTo(request, commands);
    if (!(answer instanceof Promise)) {
      say(answer);
      socket.end();
      return;
    }
    // The request came in time. What it asks for takes as long as the disk does.
    clearTimeout(timer);
    void answer.then((content) => {
      say(content);
      socket.end();
    });
  };
  socket.on('data', onData);
}

export interface Channel {
  /** Takes away what a clean stop leaves nothing of. The process has to end right after. */
  clear(): void;
}

/**
 * Makes this process the one hub of a state folder, or resolves to null when another one is.
 *
 * The name of the process comes first: whoever has the lock can then be told for sure. The
 * lock decides alone. On Linux it cannot be the file of the channel: a
 * killed hub leaves that, and when several start at once, one removes the new file of
 * another. Then the record, so that it is right for whoever finds the channel. Only the hub
 * that gets the channel leaves one.
 */
export async function becomeTheHub(
  stateDir: string,
  record: HubRecord,
  commands: Commands
): Promise<Channel | null> {
  await hold(hubProcessName(stateDir, record.pid));
  if (!(await hold(hubLockName(stateDir)))) return null;

  const { address } = openHubChannel(stateDir);
  const isFile = process.platform !== 'win32';
  // Only where the lock is no lock: macOS, or a container that shares the folder.
  if (isFile && (await isAnswered(address))) return null;
  const kept = keepRecord(stateDir, record);
  try {
    kept.write();
    if (isFile) fs.rmSync(address, { force: true });
    await listen(address, (socket) => serve(socket, commands, kept));
  } catch (err) {
    kept.clear();
    if (isTaken(err)) return null;
    throw err;
  }
  return {
    clear() {
      if (isFile) fs.rmSync(address, { force: true });
      kept.clear();
    },
  };
}
