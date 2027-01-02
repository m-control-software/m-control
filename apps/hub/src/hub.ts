import { type Windows, windowsOf } from '@m-control/agents';
import type { Route } from '@m-control/contracts';
import {
  ConfigError,
  HubStatus,
  Installation,
  hubDemoMark,
  hubPort,
  hubPortVariable,
  homeFolder,
  hubStateDir,
  whyNotThisFolder,
} from '@m-control/core';
import * as fs from 'fs';
import type { Handlers } from './adapters/api';
import { Channel, becomeTheHub } from './adapters/channel';
import { openDevicesFile } from './adapters/devices-file';
import { endProcess } from './adapters/ending';
import { describeFault, openLog } from './adapters/log';
import { type PageFile, readPage } from './adapters/page';
import { secrets } from './adapters/secrets';
import { RunningServer, startServer } from './adapters/server';
import { type Store, openStore } from './adapters/store';
import type { Migration } from './adapters/store/migrations';
import { Board } from './app/board';
import { Conversations, type ReadConversation } from './app/conversations';
import { Demo, sceneIn } from './app/demo';
import { SCENES, type SceneName } from './app/demo-scenes';
import { Devices } from './app/devices';
import type { HookEvents } from './app/hook-events';
import { noticesOf } from './app/notices';
import { type Places, SessionActions } from './app/session-actions';
import { Settings } from './app/settings';
import { MINUTE_MS, cleanEveryHour, every } from './cleaning';
import { compose } from './compose';
import { CLOCK, readRealSessions, tellActed } from './reading';

/** How long a stop lets requests run, and how long it may take in all. */
export const REQUESTS_MS = 3000;
export const STOP_MS = 5000;

/** Exit codes. `mctl hub start` reads the last one: it waits for the other hub then. */
export const EXIT = { clean: 0, failed: 1, otherHub: 3 } as const;

export interface HubOptions<Routes extends Record<string, Route>> {
  copy: Installation;
  stateDir: string;
  port: number;
  /** The scene of a demo hub, whose sessions are all made up. Without it, this is a real hub. */
  demo?: SceneName;
  routes: Routes;
  handlersOf(
    devices: Devices,
    board: Board,
    settings: Settings,
    conversations: Conversations,
    sessionActions: SessionActions,
    hookEvents: Pick<HookEvents, 'take'>
  ): Handlers<Routes>;
  /** The layouts of the store. Only a test has other ones. */
  migrations?: readonly Migration[];
  /** What shows windows on this screen. Only a test has another one. */
  windows?: Windows;
}

/** In a demo nobody has the scope for one, and no session of it changes by a word from outside. */
const NO_HOOKS: Pick<HookEvents, 'take'> = { take: () => ({ taken: true }) };

/** Where the hub of a copy runs, and as what: from its arguments and its environment. */
export function placeOf(
  { kind }: Pick<Installation, 'kind'>,
  args: readonly string[]
) {
  const demo = sceneIn(args);
  const isDemo = demo !== undefined;
  return {
    demo,
    stateDir: hubStateDir(kind, process.env, isDemo),
    port: hubPort(kind, process.env, isDemo),
  };
}

const MARK =
  'This is the folder of a demo hub of m-control. Everything in it was made by a demo, and its sessions are made up.\n' +
  'No other hub uses it as long as this file is here. When no demo runs, you can delete the whole folder.\n';

/**
 * Runs the hub until somebody stops it. It ends the process itself, because the names that it
 * holds have to be free only when the process is gone. A fault before it runs is thrown.
 */
export async function runHub<Routes extends Record<string, Route>>({
  copy,
  stateDir,
  port,
  demo: scene,
  routes,
  handlersOf,
  migrations,
  windows = windowsOf({
    env: process.env,
    platform: process.platform,
    clock: CLOCK,
  }) ?? undefined,
}: HubOptions<Routes>): Promise<void> {
  const isDemo = scene !== undefined;
  const refuseFolder = () => {
    const why = whyNotThisFolder(stateDir, isDemo);
    if (why !== undefined) throw new ConfigError(why);
  };
  // Before anything is written there, the log too.
  refuseFolder();
  const since = new Date().toISOString();
  const { root, version, kind } = copy;
  const log = openLog(stateDir);
  let phase: HubStatus['phase'] = 'starting';
  let server: RunningServer | undefined;
  let channel: Channel | null = null;
  let store: Store | undefined;
  let devices: Devices | undefined;
  /** What serves the clients. */
  let served:
    | Pick<ReturnType<typeof compose>, 'removeDevice' | 'listDevices'>
    | undefined;
  let demo: Demo | undefined;
  let reading: ReturnType<typeof readRealSessions> | undefined;
  let claudeFolderNotRead = false;
  /** Empty at every start. Whoever finds sessions puts them there. */
  const board = new Board();
  /** What was wrong with the list of devices: see OpenDevicesFile. */
  let lostDevices: string | null = null;
  let devicesFault: string | null = null;
  let toldDevices = () => Promise.resolve();

  const status = (): HubStatus => ({
    phase,
    version,
    kind,
    ...(isDemo && { demo: true }),
    root,
    pid: process.pid,
    port: server?.port ?? null,
    since,
    logFault: log.fault(),
    lostDevices,
    devicesFault,
    // Nobody can say it before the config was read, and a demo does not read it.
    ...(reading && {
      configNotUsed: !reading.isConfigUsed,
      claudeFolderNotRead,
      hookTrials: reading.hookEvents.trials,
    }),
    store: {
      replaced: store?.replaced ?? null,
      newerBy: store?.newerBy ?? null,
    },
  });

  /** Only while it runs: nobody can use one before, and it is of no use after. */
  const whileRunning = <T extends object>(give: (from: Devices) => T) =>
    phase === 'running' && devices && server
      ? { ...give(devices), port: server.port }
      : undefined;

  /** Does what the hub can go on without, and logs why when it fails. */
  const attempt = (event: string, act: () => void, fields = {}) => {
    try {
      act();
    } catch (err) {
      log.write('error', event, { ...fields, ...describeFault(err) });
    }
  };

  /**
   * For a removal over the local channel. Whoever asks has to know whether it lasts, so the answer
   * comes after the write.
   */
  async function removeDevice(
    { removeDevice: remove }: NonNullable<typeof served>,
    id: unknown
  ): Promise<object> {
    const removal = remove(String(id));
    if (typeof removal === 'string') return { error: removal };
    const { ended: streams, written } = removal;
    const fault = await written;
    return fault === null
      ? { removed: id, streams, written: true }
      : { removed: id, streams, written: false, fault };
  }

  /** Only the hub that has the lock may open the file. */
  async function openTheStore(): Promise<Store> {
    const opened = await openStore({
      stateDir,
      copy,
      migrations,
      onLeftOver: (err) =>
        log.write('warn', 'store-left-over', describeFault(err)),
    });
    const { replaced, newerBy, changedFrom } = opened;
    if (replaced !== null) log.write('error', 'store-replaced');
    if (newerBy !== null)
      log.write('info', 'store-is-newer', { changedBy: newerBy });
    if (changedFrom !== null)
      log.write('info', 'store-changed', { from: changedFrom });
    cleanEveryHour((now) =>
      attempt('store-not-cleaned', () => opened.clean(now))
    );
    return opened;
  }

  /** Only the hub that has the lock may read and write the file. */
  async function openDevices(): Promise<Devices> {
    const { list, lost, fault, save, told } = await openDevicesFile(stateDir);
    toldDevices = told;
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
        // The sign-in stands also without it: a full disk must not lock the owner out.
        const entry = { at: new Date(), kind: 'device-added', device } as const;
        attempt('audit-not-written', () => store?.audit.add(entry), {
          device: device.id,
        });
        board.putDevice(device);
      },
      onNotSaved: (err) =>
        log.write('error', 'devices-not-saved', describeFault(err)),
    });
  }

  /**
   * Without a page the hub runs all the same: the hooks and `mctl` need it, and it says at `/`
   * how to get one. The trial of a version is stricter, see check.ts.
   */
  function openPage(): PageFile[] | undefined {
    let page: PageFile[] | undefined;
    attempt('page-not-read', () => (page = readPage(copy, isDemo)));
    return page;
  }

  async function stop(reason: string): Promise<void> {
    if (phase === 'stopping') return;
    phase = 'stopping';
    demo?.stop();
    reading?.stop();
    windows?.stop();
    log.write('info', 'stopping', { reason });
    // Everything below has to be done by then.
    setTimeout(() => {
      log.write('error', 'stop-too-slow');
      endProcess(EXIT.failed, 0);
    }, STOP_MS).unref();
    await Promise.all([
      server?.stop(REQUESTS_MS),
      // Or somebody who was signed out would be back after the next start. It has as long as a request.
      Promise.race([
        devices?.writeAgain(),
        new Promise((resolve) => setTimeout(resolve, REQUESTS_MS).unref()),
      ]),
    ]);
    // Whatever the requests wrote is in it by now.
    attempt('store-not-closed', () => store?.close());
    log.write('info', 'stopped');
    channel?.clear();
    endProcess(EXIT.clean);
  }

  const crash = (err: unknown) => {
    log.write('error', 'crashed', describeFault(err));
    // The message can quote data, so it goes nowhere. The place is in the log.
    process.stderr.write('The hub has crashed. Its log says where.\n');
    endProcess(EXIT.failed);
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
      devices: () =>
        phase === 'running' && served && devices
          ? { devices: served.listDevices(), notWritten: devices.notWritten }
          : undefined,
      removeDevice: (id) =>
        phase === 'running' && served ? removeDevice(served, id) : undefined,
      ...(!isDemo && {
        hook: () =>
          whileRunning(({ hookCredential }) => ({ hook: hookCredential })),
      }),
      ...(isDemo && {
        demo: (request) =>
          phase === 'running' ? demo?.command(request) : undefined,
      }),
    }
  );
  if (channel === null) {
    process.stderr.write('Another hub has this state folder.\n');
    process.exit(EXIT.otherHub);
  }
  try {
    // Again, and this time nobody else can write there: two that start at once both came so far.
    refuseFolder();
    if (isDemo) fs.writeFileSync(hubDemoMark(stateDir), MARK);
    const opened = (store = await openTheStore());
    const known = (devices = await openDevices());
    const settings = new Settings({
      kept: opened.settings,
      board,
      hubId: known.hubId,
      onNotUsed: (setting) =>
        log.write('warn', 'setting-not-used', { setting }),
    });
    // The one place where sessions and their conversations come from. A demo takes it instead of a real source, and never
    // next to one. Before the server, so that nobody sees the board without them.
    let readConversation: ReadConversation;
    let places: Places | 'demo';
    if (scene !== undefined) {
      demo = new Demo({
        board,
        hubId: known.hubId,
        now: Date.now,
        later: (act, ms) => {
          const timer = setTimeout(act, ms);
          return () => clearTimeout(timer);
        },
      });
      demo.play(SCENES[scene]);
      const played = demo;
      readConversation = (id, place) => played.readConversation(id, place);
      places = 'demo';
    } else {
      const real = (reading = readRealSessions({
        board,
        hubId: known.hubId,
        log,
        env: process.env,
        home: homeFolder(),
        platform: process.platform,
      }));
      readConversation = real.readConversation;
      places = real.places;
    }
    const { api, streams } = (served = compose({
      board,
      devices: known,
      onRemoved: (device) => {
        log.write('info', 'device-removed', { device: device.id });
        // It is out also without this, as a sign-in stands without its record.
        const entry = {
          at: new Date(),
          kind: 'device-removed',
          device,
        } as const;
        attempt('audit-not-written', () => opened.audit.add(entry), {
          device: device.id,
        });
      },
      startedAt: since,
      isDemo,
      notices: noticesOf({
        storeReplaced: opened.replaced,
        lostDevices,
        devicesFault,
        configNotUsed: reading?.isConfigUsed === false,
      }),
      routes,
      handlers: handlersOf(
        known,
        board,
        settings,
        new Conversations({
          board,
          devices: known,
          read: readConversation,
          onLeftOut: (why) =>
            log.write('error', 'conversation-entry-left-out', { ...why }),
        }),
        new SessionActions({
          board,
          devices: known,
          places,
          windows: windows ?? null,
          elapsed: CLOCK.elapsed,
          onActed: (what) => tellActed(log, what),
        }),
        reading?.hookEvents ?? NO_HOOKS
      ),
      page: openPage(),
      onFault: (route, fault) =>
        log.write('error', 'request-failed', {
          route,
          ...describeFault(fault),
        }),
      actionLog: opened.actions,
      onActionNotSaved: (route, fault) =>
        log.write('error', 'action-not-saved', {
          route,
          ...describeFault(fault),
        }),
      // Only the hub can read a cursor, so whoever looks for a fault needs the number.
      onNotResumed: (device, after) =>
        log.write('info', 'stream-not-resumed', { device, after }),
    }));
    every(MINUTE_MS, () => void known.writeAgain());
    // Not every hour: a computer that is turned off after midnight ends no stream.
    every(MINUTE_MS, () => known.seen(streams.perDevice().keys()));
    // Before it runs, because `mctl hub start` asks for it then. It takes a second at the most.
    claudeFolderNotRead = (await reading?.isVariableLeftOut()) ?? false;
    if (claudeFolderNotRead) log.write('warn', 'claude-folder-not-read');
    server = await startServer(api, port, streams, hubPortVariable(isDemo));
    // From now on somebody can hear what was lost. If this fails, the next hub says it again.
    attempt('store-not-written', opened.started);
    await toldDevices().catch((err: unknown) =>
      log.write('error', 'devices-not-saved', describeFault(err))
    );
  } catch (err) {
    demo?.stop();
    reading?.stop();
    attempt('store-not-closed', () => store?.close());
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
      if (phase === 'stopping') return endProcess(EXIT.failed);
      void stop(signal).catch(crash);
    });
  }
  phase = 'running';
  log.write('info', 'started', {
    version,
    kind,
    ...(isDemo && { demo: true }),
    pid: process.pid,
    port: server.port,
  });
}
