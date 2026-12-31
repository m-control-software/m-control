import type { Notice, Route } from '@m-control/contracts';
import { type Handlers, createApi } from './adapters/api';
import { newCursors } from './adapters/cursor';
import type { PageFile } from './adapters/page';
import { secrets } from './adapters/secrets';
import { type StreamLimits, StreamSockets } from './adapters/stream-ws';
import { type ActionLog, Actions } from './app/actions';
import type { Board } from './app/board';
import type { Devices, ListedDevice, RemovedDevice } from './app/devices';
import { EventStream, type StreamOptions } from './app/stream';

export interface Composition<Routes extends Record<string, Route>> {
  board: Board;
  devices: Pick<
    Devices,
    'hubId' | 'known' | 'find' | 'isOfCommandLine' | 'all' | 'remove' | 'seen'
  >;
  /** A device was taken out, and its streams have ended. */
  onRemoved(device: RemovedDevice): void;
  /** When this hub was started, in UTC. */
  startedAt: string;
  /** The sessions of this hub are made up. */
  isDemo: boolean;
  notices: Notice[];
  /** What the store knows of the actions that ran. */
  actionLog: ActionLog;
  routes: Routes;
  handlers: Handlers<Routes>;
  /** undefined: this hub has no page. */
  page: readonly PageFile[] | undefined;
  /** With the name of the route, or `stream`. */
  onFault(route: string, fault: unknown): void;
  onNotResumed: StreamOptions['onNotResumed'];
  onActionNotSaved(route: string, fault: unknown): void;
  limits?: Partial<StreamLimits>;
}

/**
 * Everything that serves a client, put together, without a port and without a file. The hub
 * runs it, and `--check` tries the very same.
 */
export function compose<Routes extends Record<string, Route>>({
  board,
  devices,
  onRemoved,
  startedAt,
  isDemo,
  notices,
  actionLog,
  routes,
  handlers,
  page,
  onFault,
  onNotResumed,
  onActionNotSaved,
  limits,
}: Composition<Routes>) {
  for (const device of devices.known()) board.putDevice(device);
  const find = (credential: string) => devices.find(credential);
  const { hubId } = devices;
  const streams = new StreamSockets({
    stream: new EventStream({
      board,
      hubId,
      startedAt,
      isDemo,
      notices,
      cursors: newCursors(),
      onNotResumed,
    }),
    find,
    isOfCommandLine: (credential) => devices.isOfCommandLine(credential),
    onBegun: (id) => devices.seen([id]),
    // Or a page that was open past midnight and is closed now would have been here yesterday.
    onEnded: (id) => devices.seen([id]),
    onFault: (fault) => onFault('stream', fault),
    limits,
  });
  const actions = new Actions({
    log: actionLog,
    digest: secrets.digest,
    clientOf: (id) =>
      devices.known().find((device) => device.id === id)?.client ?? 'other',
    onNotSaved: onActionNotSaved,
  });
  const api = createApi(routes, handlers, {
    find,
    onFault,
    actions,
    streams,
    page,
    isDemo,
  });
  /**
   * Signs a device out. All of it but the write happens in one step, so nothing can begin in between.
   * The streams of the device end before the others are told: it learns no more than somebody whose
   * credential nobody knows.
   */
  function removeDevice(id: string) {
    const removal = devices.remove(id);
    if (typeof removal === 'string') return removal;
    const ended = streams.endDevice(id);
    // One is left when that is the id of the command line too.
    const left = devices.known().find((device) => device.id === id);
    if (left) board.putDevice(left);
    else board.removeDevice(hubId, id);
    onRemoved(removal.device);
    return { ended, written: removal.written };
  }

  /** Who can sign in, and how many streams each of them has now. */
  function listDevices(): (ListedDevice & { open: number })[] {
    const open = streams.perDevice();
    return devices
      .all()
      .map((device) => ({ ...device, open: open.get(device.id) ?? 0 }));
  }

  return { api, streams, removeDevice, listDevices };
}
