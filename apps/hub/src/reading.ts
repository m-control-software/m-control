import {
  type ClaudeNotice,
  type Clock,
  type ConversationFault,
  type Fault,
  type Source,
  Sources,
  claudeSources,
  profilesIn,
} from '@m-control/agents';
import { loadUserConfig } from '@m-control/core';
import { type Log, describeFault } from './adapters/log';
import type { Board } from './app/board';
import type { ReadConversation } from './app/conversations';
import { HookEvents, type NotUsed } from './app/hook-events';
import type { ActedOnSession, Places } from './app/session-actions';
import { ShownSessions } from './app/sessions';

/** The clocks of the machine. No timer of the reading keeps a hub alive that stops. */
export const CLOCK: Clock = {
  wall: Date.now,
  elapsed: () => performance.now(),
  after: (ms, act) => {
    const timer = setTimeout(act, ms).unref();
    return () => clearTimeout(timer);
  },
};

interface From {
  sources: readonly Source[];
  board: Pick<Board, 'putSession' | 'removeSession'>;
  hubId: string;
  clock: Clock;
  onFault(fault: Fault): void;
  onNotShown(pid: number | null, error: unknown): void;
  onConversationNotRead?(fault: ConversationFault): void;
  /** Events of hooks that no session has used, once a minute at most. */
  onHooksNotUsed?(counts: NotUsed): void;
  /** After every read, when the board has what it found. */
  onRead?(): void;
}

export interface Shows {
  readonly places: Places;
  readonly readConversation: ReadConversation;
  readonly hookEvents: HookEvents;
  stop(): void;
}

/** From the sources to the board: the way of every session that is read, in a hub and in its trial. */
export function showSessionsOf(given: From): Shows {
  const { board, hubId, clock, onFault, onNotShown, onRead } = given;
  const sources: Sources = new Sources({
    hubId,
    sources: given.sources,
    clock,
    onFault,
    onConversationNotRead: given.onConversationNotRead,
    onRead: () => {
      hookEvents.lookAgain();
      shown.update();
      onRead?.();
    },
  });
  const shown = new ShownSessions({ sources, board, clock, onNotShown });
  const hookEvents = new HookEvents({
    sources,
    clock,
    onChanged: () => shown.update(),
    onNotUsed: (counts) => given.onHooksNotUsed?.(counts),
  });
  sources.start();
  shown.start();
  return {
    hookEvents,
    readConversation: (id, place) => sources.conversationOf(id, place),
    places: {
      processOf: (id) => sources.processOf(id),
      folderOf: (id) => sources.folderOf(id),
    },
    stop: () => {
      hookEvents.stop();
      shown.stop();
      sources.stop();
    },
  };
}

interface RealSessionsOptions extends Pick<From, 'board' | 'hubId'> {
  log: Pick<Log, 'write'>;
  env: NodeJS.ProcessEnv;
  home: string;
  platform: NodeJS.Platform;
}

/**
 * The profiles that the user config names. One that cannot be used never stops the hub: it reads
 * what a config without profiles means then. Nothing of the file gets into the log, and it has tokens.
 */
function profilesOf(
  log: Pick<Log, 'write'>,
  machine: { home: string; platform: NodeJS.Platform }
) {
  const notUsed = (because: 'file' | 'profiles', fields = {}) =>
    log.write('warn', 'config-not-used', { because, ...fields });
  try {
    const profiles = profilesIn(loadUserConfig(machine.home), machine);
    const isConfigUsed = profiles.problems.length === 0;
    if (!isConfigUsed) notUsed('profiles');
    return { profiles, isConfigUsed };
  } catch (err) {
    notUsed('file', describeFault(err));
    return { profiles: profilesIn(null, machine), isConfigUsed: false };
  }
}

/** The sessions of the agents on this machine. A demo hub never gets here. */
export function readRealSessions({
  log,
  env,
  home,
  platform,
  ...more
}: RealSessionsOptions): Shows & {
  readonly isConfigUsed: boolean;
  isVariableLeftOut(): Promise<boolean>;
} {
  const { profiles, isConfigUsed } = profilesOf(log, { home, platform });
  const claude = claudeSources({
    profiles: profiles.claude,
    env,
    home,
    platform,
    clock: CLOCK,
    onNotice: (notice) => tellNotice(log, notice),
  });
  const showing = showSessionsOf({
    ...more,
    sources: claude.sources,
    clock: CLOCK,
    onFault: (fault) => tellFault(log, fault),
    onNotShown: (pid, error) =>
      log.write('error', 'session-not-shown', { pid, ...describeFault(error) }),
    onConversationNotRead: (fault) => tellConversation(log, fault),
    onHooksNotUsed: (counts) =>
      log.write('info', 'hook-events-not-used', { ...counts }),
  });
  return {
    isConfigUsed,
    readConversation: showing.readConversation,
    places: showing.places,
    hookEvents: showing.hookEvents,
    stop: () => {
      showing.stop();
      claude.stop();
    },
    isVariableLeftOut: claude.isVariableLeftOut,
  };
}

// Every word below is from a list in the code of m-control, and a source has the number of its entry in
// the config: never a path, a folder, a label or a title.

export function tellNotice(log: Pick<Log, 'write'>, notice: ClaudeNotice) {
  if (notice.about === 'folder') {
    const level = notice.is === 'network' ? 'warn' : 'info';
    return log.write(level, 'claude-folder', {
      source: notice.source,
      is: notice.is,
    });
  }
  if (notice.about === 'session-log')
    return log.write('warn', 'session-log-not-read', {
      source: notice.source,
      is: notice.is,
      pid: notice.pid,
    });
  const isFine = notice.is === 'ready' || notice.is === 'off';
  log.write(isFine ? 'info' : 'warn', 'start-times', {
    is: notice.is,
    ...('pid' in notice && { helper: notice.pid }),
  });
}

export function tellConversation(
  log: Pick<Log, 'write'>,
  { source, is, pid, error }: ConversationFault
) {
  log.write('warn', 'session-conversation-not-read', {
    source,
    is,
    pid,
    ...(error !== null && describeFault(error)),
  });
}

/** Of these two the page says little, so whoever looks for the reason comes here. */
export const tellActed = (
  log: Pick<Log, 'write'>,
  { what, ...more }: ActedOnSession
) =>
  log.write(
    ['failed', 'late'].includes(more.outcome) ? 'warn' : 'info',
    what,
    more
  );

export function tellFault(log: Pick<Log, 'write'>, fault: Fault) {
  const { source, reason, pid, field, error } = fault;
  // One session that is `invalid` names its field, and a whole answer that is so has none.
  if (field === null && ['threw', 'late', 'invalid'].includes(reason))
    log.write('error', 'source-failed', {
      source,
      reason,
      ...(error !== null && describeFault(error)),
    });
  else log.write('warn', 'session-not-read', { source, reason, pid, field });
}
