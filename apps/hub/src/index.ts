/**
 * @m-control/hub - entry point. `mctl hub start` runs it as a process of its own; run it
 * yourself to have it in the foreground, where Ctrl+C stops it. With `--check` it only says
 * whether it could run, see check.ts. With `--demo` or `--demo=<scene>` its sessions are made up, see
 * app/demo.ts.
 */

import {
  type ConversationQuery,
  type Device,
  type HookEvent,
  ROUTES,
  type SessionAction,
  type SettingsChange,
  type SignIn,
} from '@m-control/contracts';
import { ConfigError, describeInstallation, findRoot } from '@m-control/core';
import { endProcess } from './adapters/ending';
import { readWholePage } from './adapters/page';
import type { Board } from './app/board';
import type { Conversations } from './app/conversations';
import type { Devices } from './app/devices';
import { health } from './app/health';
import type { HookEvents } from './app/hook-events';
import type { SessionActions } from './app/session-actions';
import type { Settings } from './app/settings';
import { checkHub } from './check';
import { EXIT, placeOf, runHub } from './hub';

/** What the hub serves. Also what the installer tries, see checkHub(). */
const PARTS = [
  ROUTES,
  (
    devices: Devices,
    _board: Board,
    settings: Settings,
    conversations: Conversations,
    sessionActions: SessionActions,
    hookEvents: Pick<HookEvents, 'take'>
  ) => ({
    health,
    signIn: ({ code }: SignIn) => devices.signIn(code),
    changeSettings: (change: SettingsChange) => settings.change(change),
    sessionConversation: (
      _body: undefined,
      { device, query }: { device: Device | null; query: ConversationQuery }
    ) => conversations.read(device, query),
    sessionWindow: (
      body: SessionAction,
      { device }: { device: Device | null }
    ) => sessionActions.showWindow(device, body),
    sessionFolder: (
      body: SessionAction,
      { device }: { device: Device | null }
    ) => sessionActions.openFolder(device, body),
    hookEvent: (event: HookEvent) => hookEvents.take(event),
  }),
] as const;

async function main(): Promise<void> {
  const root = findRoot('hub', __dirname);
  if (root === null) {
    throw new ConfigError(
      `This file has to stay in apps/hub of a checkout or of an installed version. It is in ${__dirname}.`
    );
  }
  const copy = describeInstallation(root);
  if (process.argv[2] === '--check') {
    await checkHub(...PARTS, readWholePage(copy));
    process.stdout.write(`hub ${copy.version}\n`);
    return;
  }
  const [routes, handlersOf] = PARTS;
  await runHub({
    copy,
    ...placeOf(copy, process.argv.slice(2)),
    routes,
    handlersOf,
  });
}

// Nothing of a client is here yet, so the message is safe to show.
main().catch((err: unknown) => {
  process.stderr.write(
    `${err instanceof Error ? err.message : String(err)}\n`,
    () => endProcess(EXIT.failed)
  );
});
