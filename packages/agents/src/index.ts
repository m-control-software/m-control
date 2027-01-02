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
  isLeftOut,
} from './claude-settings';
import type { LogFiles, LogNotRead } from './claude-logs';
import { type HookPolicy, policyIn } from './claude-policy';
import { isTooOld } from './claude-version';
import { namesOf, realPathOf, sessionFilesIn } from './node/files';
import { logFilesIn } from './node/logs';
import { startProgram, startTimeCommand } from './node/powershell';
import { isThere, startedInProc } from './node/proc';
import { fileSources, registrySources } from './node/policy';
import { openFolderCommand, showWindowCommand } from './node/window';
import { Patience } from './patience';
import { type Profile, USUAL } from './profiles';
import type { Processes } from './processes';
import type { Clock, Source } from './sources';
import { StartTimes, type StartTimesNotice } from './start-times';
import { WindowHelpers, type Windows } from './window';

export * from './facts';
export type { Moment } from './history';
export { HOOK_LIMIT_MS, type HookSays } from './hook-facts';
export { saysOf } from './hook-lists';
export type { PerProcess } from './identity';
export * from './sources';
export { configDirOf } from './claude-settings';
export { claudeRegistry, type SessionFiles } from './claude-registry';
/** For scripts/measure-sessions.mjs, which asks real logs how far their last message is from the end. */
export { lastMessageIn } from './claude-log';
export type { LogFiles } from './claude-logs';
export {
  ClaudeConversations,
  type ConversationFiles,
} from './claude-conversations';
export {
  type ConversationAnswer,
  type ConversationAsked,
  type ConversationNotRead,
  type ConversationPart,
  type ConversationPlace,
  withoutEntries,
} from './conversation';
/** For `mctl hub hooks`, which alone writes what changeHooks() makes. */
export { CLAUDE_EVENTS } from './claude-events';
export {
  changeHooks,
  claudeHook,
  HOOK_PROGRAM,
  type HooksChange,
  type NotUnderstood,
} from './claude-hooks';
export type { HookPolicy } from './claude-policy';
export { HOOKS_NEED } from './claude-version';
export type { ConversationFault } from './sources';
export type { Processes } from './processes';
export type { SessionProcess, Shown, Windows } from './window';
export {
  type Machine,
  type Profile,
  type ProfiledAgent,
  type Profiles,
  profilesIn,
} from './profiles';

/** For the log. It has words from fixed lists, the name of a source and a PID, and never a path or a label. */
export type ClaudeNotice =
  | {
      readonly about: 'folder';
      readonly source: string;
      readonly is: FolderFrom;
    }
  /** Of the session of this process, the end of the log is not known. */
  | {
      readonly about: 'session-log';
      readonly source: string;
      readonly is: LogNotRead;
      readonly pid: number;
    }
  | ({ readonly about: 'start-times' } & (
      | StartTimesNotice
      | { readonly is: 'off' }
    ));

/**
 * The sessions of Claude Code on this machine, with one source for each profile. They share one view
 * of the processes, and so the one helper on Windows. It throws for a setting that it does not know.
 */
export function claudeSources(given: {
  /** From profilesIn(). null: the config names none, so CLAUDE_CONFIG_DIR counts. */
  readonly profiles: readonly Profile[] | null;
  readonly env: NodeJS.ProcessEnv;
  readonly home: string;
  readonly platform: NodeJS.Platform;
  readonly clock: Clock;
  onNotice(notice: ClaudeNotice): void;
}): {
  readonly sources: Source[];
  /**
   * Whether CLAUDE_CONFIG_DIR names a folder that is none of the profiles. false: no, or a folder has not
   * answered within a second. It never throws.
   */
  isVariableLeftOut(): Promise<boolean>;
  stop(): void;
} {
  const { env, home, platform, clock, onNotice } = given;
  const isOff = areStartTimesOff(env);
  const folders = foldersOf(given.profiles, env, home, platform);
  for (const { name: source, from } of folders)
    onNotice({ about: 'folder', source, is: from });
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
  const homes = namesOf(home);
  const patience = new Patience(clock);
  return {
    sources: folders.map(({ name, key, label, dir, from }) => {
      const isNear = from !== 'network';
      const logs = isNear ? logFilesIn(dir) : null;
      return claudeRegistry({
        name,
        profile: key,
        label,
        files: isNear ? sessionFilesIn(dir) : NOTHING_THERE,
        logs: logs ?? NO_LOGS,
        conversations: logs && { files: logs, giveBack },
        onLogNotRead: (pid, is) =>
          onNotice({ about: 'session-log', source: name, is, pid }),
        processes,
        patience,
        clock,
        platform,
        homes,
      });
    }),
    isVariableLeftOut: () =>
      isLeftOut(given.profiles, env, { home, platform }, (dir) =>
        patience.wait(dir, () => realPathOf(dir))
      ).catch(() => false),
    stop: () => helper?.stop(),
  };
}

/**
 * Says for a config folder whether a policy is seen that may block the hooks of a user. On Windows it starts reg.exe, once
 * for all folders, so only when the user asks.
 */
export function claudePolicies(
  env: NodeJS.ProcessEnv,
  platform: NodeJS.Platform
): (configDir: string) => Promise<HookPolicy> {
  const registry = registrySources(env, platform);
  return async (configDir) =>
    policyIn([...(await fileSources(configDir, env, platform)), ...registry]);
}

/** Whether only a Claude Code that is too old for the hooks runs in a config folder now. */
export const isClaudeTooOld = (configDir: string): Promise<boolean> =>
  isTooOld(sessionFilesIn(configDir), isThere);

/** What shows windows here, for the actions of the page. null: there is no way on this system. */
export const windowsOf = (given: {
  readonly env: NodeJS.ProcessEnv;
  readonly platform: NodeJS.Platform;
  readonly clock: Clock;
}): Windows | null =>
  given.platform === 'win32'
    ? new WindowHelpers({
        clock: given.clock,
        showWindow: startProgram(showWindowCommand(given.env), 'close'),
        openFolder: startProgram(openFolderCommand(given.env), 'close'),
      })
    : null;

/** Each config folder that is read, and what it is called in the log: by its place in the list. */
function foldersOf(
  profiles: readonly Profile[] | null,
  env: NodeJS.ProcessEnv,
  home: string,
  platform: NodeJS.Platform
) {
  if (profiles === null)
    return [
      {
        name: 'claude',
        key: USUAL,
        label: null,
        ...configDirOf(env, home, platform),
      },
    ];
  return profiles.map(({ key, label, dir, isUsual, entry }) =>
    isUsual
      ? { name: 'claude', key, label, ...configDirOf({}, home, platform) }
      : { name: `claude-${entry}`, key, label, dir, from: 'config' as const }
  );
}

/** What waits for the thread runs first: a timer, a request, the end of a read. */
const giveBack = () => new Promise<void>((resolve) => setImmediate(resolve));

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
