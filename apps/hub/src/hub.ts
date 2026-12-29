import type { Route } from '@m-control/contracts';
import { HubStatus, Installation } from '@m-control/core';
import * as fs from 'fs';
import type { Handlers } from './adapters/api';
import { Channel, becomeTheHub } from './adapters/channel';
import { openDevicesFile } from './adapters/devices-file';
import { describeFault, openLog } from './adapters/log';
import { secrets } from './adapters/secrets';
import { RunningServer, startServer } from './adapters/server';
import { Board } from './app/board';
import { Devices } from './app/devices';
import { compose } from './compose';

/** How long a stop lets requests run, and how long it may take in all. */
const REQUESTS_MS = 3000;
const STOP_MS = 5000;

/** Exit codes. `mctl hub start` reads the last one: it waits for the other hub then. */
export const EXIT = { clean: 0, failed: 1, otherHub: 3 } as const;

export interface HubOptions<Routes extends Record<string, Route>> {
  copy: Installation;
  stateDir: string;
  port: number;
  routes: Routes;
  handlersOf(devices: Devices, board: Board): Handlers<Routes>;
}

/**
 * Runs the hub until somebody stops it. It ends the process itself, because the names that it
 * holds have to be free only when the process is gone. A fault before it runs is thrown.
 */
export async function runHub<Routes extends Record<string, Route>>({
  copy,
  stateDir,
  port,
  routes,
  handlersOf,
}: HubOptions<Routes>): Promise<void> {
  const since = new Date().toISOString();
  const { root, version, kind } = copy;
  const log = openLog(stateDir);
  let phase: HubStatus['phase'] = 'starting';
  let server: RunningServer | undefined;
  let channel: Channel | null = null;
  let devices: Devices | undefined;
  /** Empty at every start. Whoever finds sessions puts them there. */
  const board = new Board();
  /** What was wrong with the list of devices: see OpenDevicesFile. */
  let lostDevices: string | null = null;
  let devicesFault: string | null = null;

  const status = (): HubStatus => ({
    phase,
    version,
    kind,
    root,
    pid: process.pid,
    port: server?.port ?? null,
    since,
    logFault: log.fault(),
    lostDevices,
    devicesFault,
  });

  /** Only while it runs: nobody can use one before, and it is of no use after. */
  const whileRunning = <T extends object>(give: (from: Devices) => T) =>
    phase === 'running' && devices && server
      ? { ...give(devices), port: server.port }
      : undefined;

  /** Only the hub that has the lock may read and write the file. */
  async function openDevices(): Promise<Devices> {
    const { list, lost, fault, save } = await openDevicesFile(stateDir);
    lostDevices = lost;
    devicesFault = fault;
    if (fault !== null)
      log.write('error', 'devices-not-opened', { code: fault });
    // Not where: the path is in the answer to `mctl hub status`, which asks for it.
    if (lost !== null) log.write('error', 'devices-lost');
    return Devices.open({
      list,
      save,
      secrets,
      now: Date.now,
      onSignIn: (device) => {
        log.write('info', 'signed-in', { device: device.id });
        board.putDevice(device);
      },
      onNotSaved: (err) =>
        log.write('error', 'devices-not-saved', describeFault(err)),
    });
  }

  async function stop(reason: string): Promise<void> {
    if (phase === 'stopping') return;
    phase = 'stopping';
    log.write('info', 'stopping', { reason });
    // Everything below has to be done by then.
    setTimeout(() => {
      log.write('error', 'stop-too-slow');
      process.exit(EXIT.failed);
    }, STOP_MS).unref();
    await server?.stop(REQUESTS_MS);
    log.write('info', 'stopped');
    channel?.clear();
    process.exit(EXIT.clean);
  }

  const crash = (err: unknown) => {
    log.write('error', 'crashed', describeFault(err));
    // The message can quote data, so it goes nowhere. The place is in the log.
    process.stderr.write('The hub has crashed. Its log says where.\n');
    process.exit(EXIT.failed);
  };

  fs.mkdirSync(stateDir, { recursive: true });
  channel = await becomeTheHub(
    stateDir,
    { pid: process.pid, version, root, since },
    {
      status,
      stop: () => void stop('command').catch(crash),
      recordFault: (err) =>
        log.write('error', 'record-not-written', describeFault(err)),
      credential: () =>
        whileRunning(({ cliCredential }) => ({ credential: cliCredential })),
      code: () => whileRunning((from) => ({ code: from.newCode() })),
    }
  );
  if (channel === null) {
    process.stderr.write('Another hub has this state folder.\n');
    process.exit(EXIT.otherHub);
  }
  try {
    const known = (devices = await openDevices());
    const { api, streams } = compose({
      board,
      devices: known,
      routes,
      handlers: handlersOf(known, board),
      onFault: (route, fault) =>
        log.write('error', 'request-failed', {
          route,
          ...describeFault(fault),
        }),
      // Only the hub can read a cursor, so whoever looks for a fault needs the number.
      onNotResumed: (device, after) =>
        log.write('info', 'stream-not-resumed', { device, after }),
    });
    server = await startServer(api, port, streams);
  } catch (err) {
    // It did not run, so the next `status` must not call this a crash.
    log.write('error', 'not-started', describeFault(err));
    channel.clear();
    throw err;
  }
  process.on('uncaughtException', crash);
  process.on('unhandledRejection', crash);
  // Ctrl+C, and on Windows also a console window that is closed. A second one ends it.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.on(signal, () => {
      if (phase === 'stopping') process.exit(EXIT.failed);
      void stop(signal).catch(crash);
    });
  }
  phase = 'running';
  log.write('info', 'started', {
    version,
    kind,
    pid: process.pid,
    port: server.port,
  });
}
