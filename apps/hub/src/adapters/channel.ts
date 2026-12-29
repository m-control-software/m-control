import {
  HubRecord,
  HubSecret,
  HubStatus,
  hubLockName,
  hubProcessName,
  hubRecordFile,
  openHubChannel,
} from '@m-control/core';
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

/** What a client gets back, and what else has to happen. */
export interface Commands {
  status(): HubStatus;
  /**
   * The first credential of a client: for `mctl` its own, and for a browser a code to trade.
   * Whoever may use this channel is the user, so nothing else is asked. undefined: not now.
   */
  credential(): HubSecret<'credential'> | undefined;
  code(): HubSecret<'code'> | undefined;
  /** Called when the answer is sent. The connection stays open until the process ends. */
  stop(): void;
}

function answerTo(command: unknown, commands: Commands): object {
  switch (command) {
    case 'status':
      return commands.status();
    case 'credential':
    case 'code':
      return commands[command]() ?? { error: 'NOT_RUNNING' };
    default:
      return { error: 'UNKNOWN_COMMAND' };
  }
}

function serve(socket: net.Socket, commands: Commands): void {
  let received = '';
  // A client that leaves early is no fault of the hub.
  socket.on('error', () => socket.destroy());
  const timer = setTimeout(() => socket.destroy(), REQUEST_MS);
  socket.on('close', () => clearTimeout(timer));
  const say = (content: object, then?: () => void) =>
    socket.write(`${JSON.stringify(content)}\n`, then);
  const onData = (chunk: Buffer) => {
    received += chunk;
    const end = received.indexOf('\n');
    if (end < 0) {
      if (received.length > MAX_REQUEST) socket.destroy();
      return;
    }
    socket.off('data', onData);
    let command: unknown;
    try {
      command = (JSON.parse(received.slice(0, end)) as { command?: unknown })
        ?.command;
    } catch {
      // The same as a command that does not exist.
    }
    if (command === 'stop') {
      clearTimeout(timer);
      // Read on, so that the end of the client is noticed.
      socket.resume();
      // The callback comes also when the client is gone: the command counts.
      say({ ...commands.status(), phase: 'stopping' }, () => commands.stop());
      return;
    }
    say(answerTo(command, commands));
    socket.end();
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
 * another. Then the record, so that it is right for whoever finds the channel.
 */
export async function becomeTheHub(
  stateDir: string,
  record: HubRecord,
  commands: Commands
): Promise<Channel | null> {
  await hold(hubProcessName(stateDir, record.pid));
  if (!(await hold(hubLockName(stateDir)))) return null;
  fs.writeFileSync(hubRecordFile(stateDir), JSON.stringify(record), {
    mode: 0o600,
  });

  const { address } = openHubChannel(stateDir);
  const isFile = process.platform !== 'win32';
  if (isFile) {
    // Only where the lock is no lock: macOS, or a container that shares the folder.
    if (await isAnswered(address)) return null;
    fs.rmSync(address, { force: true });
  }
  try {
    await listen(address, (socket) => serve(socket, commands));
  } catch (err) {
    if (isTaken(err)) return null;
    throw err;
  }
  return {
    clear() {
      if (isFile) fs.rmSync(address, { force: true });
      fs.rmSync(hubRecordFile(stateDir), { force: true });
    },
  };
}
