import {
  type WebSocketServerLike,
  createAdaptorServer,
} from '@hono/node-server';
import { MControlError, hubPortVariable } from '@m-control/core';
import type { Server } from 'http';
import type { AddressInfo, Socket } from 'net';
import { type Address, addressOf } from '../domain/gate';
import type { StreamSockets } from './stream-ws';

/**
 * This machine only. Not `localhost`, which can also be `::1`: another program could listen
 * there with the same port, and a page would have two origins.
 */
const HOST = '127.0.0.1';

export interface RunningServer {
  port: number;
  /** Ends every stream, lets running requests end for `limitMs`, and closes every connection. */
  stop(limitMs: number): Promise<void>;
}

function cannotListen(
  port: number,
  variable: string,
  err: NodeJS.ErrnoException
): MControlError {
  const why: Record<string, string> = {
    EADDRINUSE:
      `Port ${port} is in use by another program. End that one, or set ` +
      `${variable} to another port, for all your terminals.`,
    EACCES:
      `The system does not allow port ${port}. On Windows it can be reserved: ` +
      '`netsh interface ipv4 show excludedportrange protocol=tcp` lists what is. ' +
      `Set ${variable} to another port, for all your terminals.`,
  };
  return new MControlError(
    why[err.code ?? ''] ??
      `Cannot listen on port ${port} (${err.message}). Set ${variable} to another port.`,
    'HUB_PORT'
  );
}

/** What answers. It gets the address of the hub with every request, to compare with. */
export interface Api {
  fetch(request: Request, address: Address): Response | Promise<Response>;
}

/** @param portVariable what the user can set to have another port */
export async function startServer(
  api: Api,
  port: number,
  streams: StreamSockets,
  portVariable = hubPortVariable(false)
): Promise<RunningServer> {
  /** Known only now when the system chooses the port, and before the first connection. */
  let address: Address | undefined;
  const server = createAdaptorServer({
    fetch: (request, env) =>
      address === undefined
        ? new Response(null, { status: 503 })
        : // The object of the adapter itself, and no copy: only with that one it makes a
          // WebSocket of a request.
          api.fetch(request, Object.assign(env, address)),
    // It listens for upgrades, answers the ones that it refuses, and closes their connection.
    // It does so only while nobody else listens for them.
    websocket: { server: streams.server as WebSocketServerLike },
    serverOptions: {
      // Any other protocol that a client offers is no matter of ours: Node goes on with HTTP.
      shouldUpgradeCallback: ({ headers }) =>
        headers.upgrade?.toLowerCase() === 'websocket',
    },
  }) as Server;
  await new Promise<void>((resolve, reject) => {
    server.once('error', (err) =>
      reject(cannotListen(port, portVariable, err))
    );
    server.listen(port, HOST, () => {
      address = addressOf((server.address() as AddressInfo).port);
      resolve();
    });
  });

  // Node closes a connection that is idle after an answer, but not one that never had a
  // request, and a browser opens some of those in advance. So this counts by itself.
  const connections = new Map<Socket, number>();
  let stopping = false;
  const closeWhenIdle = (socket: Socket) => {
    if (connections.get(socket) === 0) socket.end(() => socket.destroy());
  };
  server.on('connection', (socket: Socket) => {
    connections.set(socket, 0);
    socket.once('close', () => connections.delete(socket));
  });
  server.on('request', ({ socket }, response) => {
    const count = (change: number) =>
      connections.set(socket, (connections.get(socket) ?? 0) + change);
    count(1);
    response.once('close', () => {
      if (!connections.has(socket)) return;
      count(-1);
      if (stopping) closeWhenIdle(socket);
    });
  });
  return {
    port: (server.address() as AddressInfo).port,
    stop: (limitMs) =>
      new Promise((resolve) => {
        stopping = true;
        const timer = setTimeout(() => server.closeAllConnections(), limitMs);
        server.close(() => {
          clearTimeout(timer);
          resolve();
        });
        // First, or a stream would end as an idle connection does, and without a word.
        void streams.close().then(() => {
          for (const socket of connections.keys()) closeWhenIdle(socket);
        });
      }),
  };
}
