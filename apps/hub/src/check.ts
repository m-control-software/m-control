import type { Route } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { type Handlers, createApi } from './adapters/api';
import { secrets } from './adapters/secrets';
import { Devices } from './app/devices';
import { addressOf } from './domain/gate';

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
  handlersOf: (devices: Devices) => Handlers<Routes>
): Promise<void> {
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
  const api = createApi(routes, handlersOf(devices), {
    find: (credential) => devices.find(credential),
    onFault: (_route, err) => (fault = err),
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
  const authorization = `Bearer ${devices.cliCredential}`;
  const { path } = routes.health;
  const expected = [
    ['The health', 200, await ask(path)],
    ['A page of another site', 403, await ask(path, { origin: 'http://x' })],
    ['A request without a credential', 401, await ask('/api/-')],
    ['One with a credential', 404, await ask('/api/-', { authorization })],
  ] as const;
  for (const [what, right, status] of expected) {
    if (status === right) continue;
    throw new MControlError(
      `${what} is answered with ${status} by this hub, and not with ${right}. Build it again.`,
      'HUB_CHECK'
    );
  }
}
