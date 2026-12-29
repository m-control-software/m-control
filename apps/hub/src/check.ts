import type { Route } from '@m-control/contracts';
import { MControlError } from '@m-control/core';
import { type Handlers, createApi } from './adapters/api';

/**
 * `--check`: whether this hub could run. The installer asks before it switches to a version,
 * while the hub of another one runs (ADR-0016). So this opens no port, takes no lock, reads no
 * setting and touches no file, and it ends by itself. That everything could be loaded is shown
 * by getting here.
 *
 * A new part of the hub is tried here too, in the same way. A store, for one, in memory.
 */
export async function checkHub<
  Routes extends Record<string, Route> & { health: Route },
>(routes: Routes, handlers: Handlers<Routes>): Promise<void> {
  let fault: unknown;
  const api = createApi(routes, handlers, (_route, err) => (fault = err));
  const { status } = await api.fetch(
    // No address is asked: the API gets the request in memory.
    new Request(`http://127.0.0.1${routes.health.path}`)
  );
  if (fault !== undefined) throw fault;
  if (status !== 200) {
    throw new MControlError(
      `The health of this hub answers ${status}. Build it again.`,
      'HUB_CHECK'
    );
  }
}
