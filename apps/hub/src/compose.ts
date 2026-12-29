import type { Device, KnownDevice, Notice, Route } from '@m-control/contracts';
import { type Handlers, createApi } from './adapters/api';
import { newCursors } from './adapters/cursor';
import { type StreamLimits, StreamSockets } from './adapters/stream-ws';
import type { Board } from './app/board';
import { EventStream, type StreamOptions } from './app/stream';

export interface Composition<Routes extends Record<string, Route>> {
  board: Board;
  devices: {
    hubId: string;
    known(): KnownDevice[];
    find(credential: string): Device | undefined;
  };
  notices: Notice[];
  routes: Routes;
  handlers: Handlers<Routes>;
  /** With the name of the route, or `stream`. */
  onFault(route: string, fault: unknown): void;
  onNotResumed: StreamOptions['onNotResumed'];
  limits?: Partial<StreamLimits>;
}

/**
 * Everything that serves a client, put together, without a port and without a file. The hub
 * runs it, and `--check` tries the very same.
 */
export function compose<Routes extends Record<string, Route>>({
  board,
  devices,
  notices,
  routes,
  handlers,
  onFault,
  onNotResumed,
  limits,
}: Composition<Routes>) {
  for (const device of devices.known()) board.putDevice(device);
  const find = (credential: string) => devices.find(credential);
  const { hubId } = devices;
  const streams = new StreamSockets({
    stream: new EventStream({
      board,
      hubId,
      notices,
      cursors: newCursors(),
      onNotResumed,
    }),
    find,
    onFault: (fault) => onFault('stream', fault),
    limits,
  });
  const api = createApi(routes, handlers, { find, onFault, streams });
  return { api, streams };
}
