import type { Device, KnownDevice, Notice, Route } from '@m-control/contracts';
import { type Handlers, createApi } from './adapters/api';
import { newCursors } from './adapters/cursor';
import type { PageFile } from './adapters/page';
import { secrets } from './adapters/secrets';
import { type StreamLimits, StreamSockets } from './adapters/stream-ws';
import { type ActionLog, Actions } from './app/actions';
import type { Board } from './app/board';
import { EventStream, type StreamOptions } from './app/stream';

export interface Composition<Routes extends Record<string, Route>> {
  board: Board;
  devices: {
    hubId: string;
    known(): KnownDevice[];
    find(credential: string): Device | undefined;
  };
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
  return { api, streams };
}
