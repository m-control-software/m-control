/**
 * @m-control/hub - entry point. `mctl hub start` runs it as a process of its own; run it
 * yourself to have it in the foreground, where Ctrl+C stops it.
 */

import { ROUTES } from '@m-control/contracts';
import {
  ConfigError,
  describeInstallation,
  findRoot,
  hubPort,
  hubStateDir,
} from '@m-control/core';
import { health } from './app/health';
import { EXIT, runHub } from './hub';

async function main(): Promise<void> {
  const root = findRoot('hub', __dirname);
  if (root === null) {
    throw new ConfigError(
      `This file has to stay in apps/hub of a checkout or of an installed version. It is in ${__dirname}.`
    );
  }
  const copy = describeInstallation(root);
  await runHub({
    copy,
    stateDir: hubStateDir(copy.kind),
    port: hubPort(copy.kind),
    routes: ROUTES,
    handlers: { health },
  });
}

// Nothing of a client is here yet, so the message is safe to show.
main().catch((err: unknown) => {
  process.stderr.write(
    `${err instanceof Error ? err.message : String(err)}\n`,
    () => process.exit(EXIT.failed)
  );
});
