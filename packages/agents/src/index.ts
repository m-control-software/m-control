/**
 * @m-control/agents - Public API
 *
 * Import `@m-control/agents`, never a path into this package.
 */

import { claudeRegistry, type SessionFiles } from './claude-registry';
import {
  areStartTimesOff,
  configDirOf,
  type FolderFrom,
} from './claude-settings';
import type { LogFiles, LogNotRead } from './claude-logs';
import { namesOf, sessionFilesIn } from './node/files';
import { logFilesIn } from './node/logs';
import { startProgram, startTimeCommand } from './node/powershell';
import { isThere, startedInProc } from './node/proc';
import type { Processes } from './processes';
import type { Clock, Source } from './sources';
import { StartTimes, type StartTimesNotice } from './start-times';

export * from './facts';
export type { PerProcess } from './identity';
export * from './sources';
export { claudeRegistry, type SessionFiles } from './claude-registry';
/** For scripts/measure-sessions.mjs, which asks real logs how far their last message is from the end. */
export { lastMessageIn } from './claude-log';
export type { LogFiles } from './claude-logs';
export type { Processes } from './processes';

/** For the log. It has words from fixed lists and a PID, and never a path. */
export type ClaudeNotice =
  | { readonly about: 'folder'; readonly is: FolderFrom }
  /** Of the session of this process, the end of the log is not known. */
  | {
      readonly about: 'session-log';
      readonly is: LogNotRead;
      readonly pid: number;
    }
  | ({ readonly about: 'start-times' } & (
      | StartTimesNotice
      | { readonly is: 'off' }
    ));

/** The sessions of Claude Code on this machine. It throws for a setting that it does not know. */
export function claudeSource(given: {
  readonly env: NodeJS.ProcessEnv;
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly clock: Clock;
  onNotice(notice: ClaudeNotice): void;
}): { readonly source: Source; stop(): void } {
  const { env, home, platform, clock, onNotice } = given;
  const isOff = areStartTimesOff(env);
  const { dir, from } = configDirOf(env, home, platform);
  onNotice({ about: 'folder', is: from });
  if (isOff) onNotice({ about: 'start-times', is: 'off' });

  const helper =
    platform === 'win32' && !isOff
      ? new StartTimes({
          ownPid: process.pid,
          clock,
          start: startProgram(startTimeCommand(env)),
          onNotice: (notice) => onNotice({ about: 'start-times', ...notice }),
        })
      : null;
  const started =
    platform === 'linux' && !isOff ? startedInProc : async () => new Map();
  const processes: Processes = {
    isThere,
    started: (pids) => (helper ? helper.started(pids) : started(pids)),
    isStarting: () => helper?.isStarting() ?? false,
  };
  const isNear = from !== 'network';
  return {
    source: claudeRegistry({
      files: isNear ? sessionFilesIn(dir) : NOTHING_THERE,
      logs: isNear ? logFilesIn(dir) : NO_LOGS,
      onLogNotRead: (pid, is) => onNotice({ about: 'session-log', is, pid }),
      processes,
      clock,
      platform,
      homes: namesOf(home),
    }),
    stop: () => helper?.stop(),
  };
}

const NOTHING_THERE: SessionFiles = {
  names: async () => null,
  look: async () => null,
  read: async () => null,
};

const NO_LOGS: LogFiles = {
  folders: async () => null,
  look: async () => null,
  readEnd: async () => null,
};
