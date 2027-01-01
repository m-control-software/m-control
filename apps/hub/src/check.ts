import {
  type Clock,
  type LogFiles,
  type SessionFiles,
  claudeRegistry,
} from '@m-control/agents';
import {
  type AgentSession,
  ROUTES,
  type Route,
  STREAM,
} from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { randomUUID } from 'crypto';
import type { Handlers } from './adapters/api';
import { BUILD_AGAIN, type PageFile } from './adapters/page';
import { secrets } from './adapters/secrets';
import { openMemoryStore, tryStore } from './adapters/store';
import { MIGRATIONS } from './adapters/store/migrations';
import { Board } from './app/board';
import { frameOf, framesOf, show } from './app/demo';
import { SCENES, type Scene } from './app/demo-scenes';
import { Devices } from './app/devices';
import { Settings } from './app/settings';
import { compose } from './compose';
import { addressOf, factsOf } from './domain/gate';
import { CLOCK, showSessionsOf } from './reading';

/**
 * `--check`: whether this hub could run. The installer asks before it switches to a version,
 * while the hub of another one runs (ADR-0016). So this opens no port, takes no lock, reads no
 * setting and touches no file outside of its own version, and it ends by itself. That everything could be loaded is shown
 * by getting here.
 *
 * A new part of the hub is tried here too, in the same way: in memory, as the devices are.
 */
export async function checkHub<
  Routes extends Record<string, Route> & { health: Route },
>(
  routes: Routes,
  handlersOf: (
    devices: Devices,
    board: Board,
    settings: Settings
  ) => Handlers<Routes>,
  page: readonly PageFile[],
  migrations = MIGRATIONS,
  scenes: Record<string, Scene> = SCENES,
  reader = claudeRegistry
): Promise<void> {
  const store = openMemoryStore(migrations);
  tryStore(store);
  const nothing = () => undefined;
  const board = new Board();
  const devices = await Devices.open({
    list: undefined,
    save: () => Promise.resolve(),
    secrets,
    now: Date.now,
    onSignIn: (device) => board.putDevice(device),
    onNotSaved: nothing,
  });
  const settings = new Settings({
    kept: store.settings,
    board,
    hubId: devices.hubId,
    onNotUsed: nothing,
  });
  let fault: unknown;
  const { api, streams, removeDevice } = compose({
    board,
    devices,
    onRemoved: nothing,
    startedAt: new Date().toISOString(),
    isDemo: false,
    notices: [],
    actionLog: store.actions,
    routes,
    handlers: handlersOf(devices, board, settings),
    page,
    onFault: (_route, err) => (fault = err),
    onNotResumed: nothing,
    onActionNotSaved: nothing,
  });

  // Every frame of a demo, so that the contract refuses none later.
  for (const [name, scene] of Object.entries(scenes))
    for (let frame = 0; frame < framesOf(scene); frame++)
      try {
        show(board, frameOf(devices.hubId, scene, frame, new Date()));
      } catch (err) {
        throw new MControlError(
          `The contract refuses frame ${frame} of "${name}", a scene of the demo. Correct it in apps/hub/src/app/demo-scenes.ts. ${String(err)}`,
          'HUB_CHECK'
        );
      }

  await readTwice(board, devices.hubId, reader);

  // No port is opened: the API gets the requests in memory. Any address does.
  const address = addressOf(1);
  const get = async (path: string, headers = {}, init: RequestInit = {}) => {
    const request = new Request(address.origin + path, {
      ...init,
      headers: { host: address.host, ...headers },
    });
    const answer = await api.fetch(request, address);
    if (fault !== undefined) throw fault;
    return answer;
  };
  const ask = async (path: string, headers = {}) =>
    (await get(path, headers)).status;
  /** The sessions of the trial that the last snapshot had. */
  let read = '';
  /** What the stream says to a device, over a WebSocket that is none. */
  const listen = async (
    credential: string,
    meanwhile: () => unknown = nothing
  ) => {
    const said: string[] = [];
    const headers = new Headers({ host: address.host });
    const facts = factsOf(headers, address.origin + STREAM.path);
    const connection = streams.accept(address, facts);
    const raw = {
      readyState: 1,
      bufferedAmount: 0,
      send: (text: string) => {
        const message = JSON.parse(text);
        said.push(message.type);
        if (message.type === 'snapshot') read = trialsIn(message.sessions);
      },
      close: (code: number) => said.push(`closed with ${code}`),
    };
    connection.onOpen(undefined, { raw });
    connection.onMessage({
      data: JSON.stringify({ type: 'hello', credential, cursor: null }),
    });
    await meanwhile();
    connection.onClose();
    if (fault !== undefined) throw fault;
    return said.join(', ');
  };
  // One browser is removed while it listens, and another one is told.
  const signIn = () => devices.signIn(devices.newCode());
  const removed = await signIn();
  let heard = '';
  const told = await listen((await signIn()).credential, async () => {
    heard = await listen(
      removed.credential,
      () => void removeDevice(removed.device.id)
    );
  });
  /** Asks as this device for another alert limit. */
  const change = async (credential: string, alertMin: number) => {
    const { method, path: where } = ROUTES.changeSettings;
    const headers = {
      authorization: `Bearer ${credential}`,
      'content-type': 'application/json',
    };
    const idempotencyKey = randomUUID();
    const body = JSON.stringify({ idempotencyKey, alertMin });
    return (await get(where, headers, { method, body })).status;
  };
  let changed: number | undefined;
  const toldOfChange = await listen((await signIn()).credential, async () => {
    changed = await change((await signIn()).credential, 15);
  });
  const authorization = `Bearer ${devices.cliCredential}`;
  const { path } = routes.health;
  // As a browser that a file on this machine leads here.
  const start = await get('/', { 'sec-fetch-site': 'cross-site' });
  const named = filesNamedIn(await start.text(), address.origin);
  const expected = [
    ['The health', 200, await ask(path)],
    ['A page of another site', 403, await ask(path, { origin: 'http://x' })],
    ['A request without a credential', 401, await ask('/api/-')],
    ['One with a credential', 404, await ask('/api/-', { authorization })],
    ['The stream without a WebSocket', 400, await ask(STREAM.path)],
    ['The stream', 'start, snapshot', await listen(devices.cliCredential)],
    [
      'The stream with two sessions that were read',
      'awaiting-permission, done',
      read,
    ],
    [
      'The stream of a browser that is removed',
      'start, snapshot, closed with 4401',
      heard,
    ],
    ['The stream of another browser', 'start, snapshot, gone', told],
    [
      'The credential of a removed browser',
      'closed with 4401',
      await listen(removed.credential),
    ],
    ['A browser that changes a limit', 200, changed],
    [
      'The stream of a browser while a limit changes',
      // The other one signs in before it does that.
      'start, snapshot, changed, changed',
      toldOfChange,
    ],
    [
      'The command line that changes a limit',
      403,
      await change(devices.cliCredential, 20),
    ],
    ['The page', 200, start.status],
    [
      'A file of the page for another site',
      403,
      await ask(named[0] ?? '/', { origin: 'http://x' }),
    ],
  ] as const;
  for (const [what, right, answer] of expected) {
    if (answer === right) continue;
    throw new MControlError(
      `${what} is answered with ${answer} by this hub, and not with ${right}. ${BUILD_AGAIN}`,
      'HUB_CHECK'
    );
  }
  for (const name of named) {
    if ((await ask(name)) === 200) continue;
    throw new MControlError(
      `The page names ${name}, and this version does not have that file. ${BUILD_AGAIN}`,
      'HUB_CHECK'
    );
  }
  if (
    !named.some((name) => name.endsWith('.js')) ||
    !start.headers.has('content-security-policy')
  )
    throw new MControlError(
      `The page has no script, or nothing says what a browser may do with it. ${BUILD_AGAIN}`,
      'HUB_CHECK'
    );
}

/** The folder of the sessions of the trial, and the label of their profile. No scene of the demo has one. */
const TRIAL = 'm-control-trial';

const trialsIn = (sessions: AgentSession[]) =>
  sessions
    .filter(
      ({ project, profile, verified }) =>
        project === TRIAL && profile === TRIAL && verified
    )
    .map(({ status }) => status)
    .sort()
    .join(', ');

/**
 * Two reads of two session files and one log that are only here, through everything that a hub runs for
 * them: between the two, one session finishes its turn. No folder is read, no process is looked at,
 * and no program is started.
 */
async function readTwice(
  board: Board,
  hubId: string,
  reader: typeof claudeRegistry
): Promise<void> {
  /** The end of a turn, later than the first read: an answer from before that is no news. */
  const logNow = () =>
    `${JSON.stringify({
      type: 'assistant',
      timestamp: new Date(Date.now() + 1).toISOString(),
      message: { stop_reason: 'end_turn' },
    })}\n`;
  let log = '';
  const fileOf = (more: object) =>
    JSON.stringify({ cwd: `/${TRIAL}`, procStart: '1', ...more });
  const turn = {
    sessionId: TRIAL,
    status: 'busy',
    statusUpdatedAt: Date.now() - 1000,
  };
  const contents: Record<string, string> = {
    '1.json': fileOf(turn),
    '2.json': fileOf({ status: 'waiting', waitingFor: 'permission prompt' }),
  };
  // These timers keep the trial alive. Without them, one that waits for ever would end as if all was well.
  const clock: Clock = {
    ...CLOCK,
    after: (ms, act) => {
      const timer = setTimeout(act, ms);
      return () => clearTimeout(timer);
    },
  };
  const files: SessionFiles = {
    names: async () => Object.keys(contents),
    look: async (name) => ({ bytes: contents[name].length }),
    read: async (name) => contents[name],
  };
  const logs: LogFiles = {
    folders: async () => [TRIAL],
    look: async () => ({ isFile: true, bytes: log.length, changedAt: 1 }),
    readEnd: async () => ({ text: log, isWhole: true }),
  };
  const source = reader({
    name: 'claude',
    profile: 'default',
    label: TRIAL,
    files,
    logs,
    // Whatever is wrong shows in what the stream has.
    onLogNotRead: () => undefined,
    conversations: null,
    processes: {
      isThere: () => true,
      started: async (pids) => new Map(pids.map((pid) => [pid, '1'])),
      isStarting: () => false,
    },
    // Where a start time is only compared.
    platform: 'linux',
    clock,
    homes: [],
  });
  await new Promise<void>((resolve) => {
    const nothing = () => undefined;
    let isLast = false;
    const reading = showSessionsOf({
      // Nobody has to wait a second for the second read.
      sources: [{ ...source, everyMs: 1 }],
      board,
      hubId,
      clock,
      // A second read would not be better.
      onFault: () => (isLast = true),
      onNotShown: nothing,
      onRead: () => {
        contents['1.json'] = fileOf({ ...turn, status: 'idle' });
        log = logNow();
        if (isLast) {
          reading.stop();
          resolve();
        }
        isLast = true;
      },
    });
  });
}

/** The paths of the files that a page needs, without a link to somewhere else. */
const filesNamedIn = (html: string, origin: string) =>
  [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)]
    .map(([, name]) => new URL(name, `${origin}/`))
    .filter((url) => url.origin === origin)
    .map(({ pathname }) => pathname);
