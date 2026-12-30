import { type Route, STREAM } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import type { Handlers } from './adapters/api';
import { secrets } from './adapters/secrets';
import { openMemoryStore, tryStore } from './adapters/store';
import { MIGRATIONS } from './adapters/store/migrations';
import { Board } from './app/board';
import { Devices } from './app/devices';
import { compose } from './compose';
import { addressOf, factsOf } from './domain/gate';

/**
 * `--check`: whether this hub could run. The installer asks before it switches to a version,
 * while the hub of another one runs (ADR-0016). So this opens no port, takes no lock, reads no
 * setting and touches no file, and it ends by itself. That everything could be loaded is shown
 * by getting here.
 *
 * A new part of the hub is tried here too, in the same way: in memory, as the devices are.
 */
export async function checkHub<
  Routes extends Record<string, Route> & { health: Route },
>(
  routes: Routes,
  handlersOf: (devices: Devices, board: Board) => Handlers<Routes>,
  migrations = MIGRATIONS
): Promise<void> {
  const store = openMemoryStore(migrations);
  tryStore(store);
  const nothing = () => undefined;
  const devices = await Devices.open({
    list: undefined,
    save: () => Promise.resolve(),
    secrets,
    now: Date.now,
    onSignIn: nothing,
    onNotSaved: nothing,
  });
  let fault: unknown;
  const board = new Board();
  const { api, streams } = compose({
    board,
    devices,
    notices: [],
    actionLog: store.actions,
    routes,
    handlers: handlersOf(devices, board),
    onFault: (_route, err) => (fault = err),
    onNotResumed: nothing,
    onActionNotSaved: nothing,
  });

  // No port is opened: the API gets the requests in memory. Any address does.
  const address = addressOf(1);
  const ask = async (path: string, headers = {}) => {
    const request = new Request(address.origin + path, {
      headers: { host: address.host, ...headers },
    });
    const { status } = await api.fetch(request, address);
    if (fault !== undefined) throw fault;
    return status;
  };
  /** What the stream says to the command line, over a WebSocket that is none. */
  const listen = () => {
    const said: string[] = [];
    const headers = new Headers({ host: address.host });
    const facts = factsOf(headers, address.origin + STREAM.path);
    const connection = streams.accept(address, facts);
    const raw = {
      readyState: 1,
      bufferedAmount: 0,
      send: (text: string) => said.push(JSON.parse(text).type),
      close: (code: number) => said.push(`closed with ${code}`),
    };
    const credential = devices.cliCredential;
    connection.onOpen(undefined, { raw });
    connection.onMessage({
      data: JSON.stringify({ type: 'hello', credential, cursor: null }),
    });
    connection.onClose();
    if (fault !== undefined) throw fault;
    return said.join(', ');
  };
  const authorization = `Bearer ${devices.cliCredential}`;
  const { path } = routes.health;
  const expected = [
    ['The health', 200, await ask(path)],
    ['A page of another site', 403, await ask(path, { origin: 'http://x' })],
    ['A request without a credential', 401, await ask('/api/-')],
    ['One with a credential', 404, await ask('/api/-', { authorization })],
    ['The stream without a WebSocket', 400, await ask(STREAM.path)],
    ['The stream', 'start, snapshot', listen()],
  ] as const;
  for (const [what, right, answer] of expected) {
    if (answer === right) continue;
    throw new MControlError(
      `${what} is answered with ${answer} by this hub, and not with ${right}. Build it again.`,
      'HUB_CHECK'
    );
  }
}
