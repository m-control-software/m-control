import {
  type ClaudeNotice,
  type Clock,
  type Fault,
  type Source,
  Sources,
  claudeSource,
} from '@m-control/agents';
import { type Log, describeFault } from './adapters/log';
import type { Board } from './app/board';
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
  source: Source;
  board: Pick<Board, 'putSession' | 'removeSession'>;
  hubId: string;
  clock: Clock;
  onFault(fault: Fault): void;
  onNotShown(pid: number | null, error: unknown): void;
  /** After every read, when the board has what it found. */
  onRead?(): void;
}

/** From a source to the board: the way of every session that is read, in a hub and in its trial. */
export function showSessionsOf(given: From): { stop(): void } {
  const { source, board, hubId, clock, onFault, onNotShown, onRead } = given;
  const sources: Sources = new Sources({
    hubId,
    sources: [source],
    clock,
    onFault,
    onRead: () => {
      shown.update();
      onRead?.();
    },
  });
  const shown = new ShownSessions({ sources, board, clock, onNotShown });
  sources.start();
  shown.start();
  return {
    stop: () => {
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

/** The sessions of the agents on this machine. A demo hub never gets here. */
export function readRealSessions({
  log,
  env,
  home,
  platform,
  ...more
}: RealSessionsOptions): { stop(): void } {
  const claude = claudeSource({
    env,
    home,
    platform,
    clock: CLOCK,
    onNotice: (notice) => tellNotice(log, notice),
  });
  const showing = showSessionsOf({
    ...more,
    source: claude.source,
    clock: CLOCK,
    onFault: (fault) => tellFault(log, fault),
    onNotShown: (pid, error) =>
      log.write('error', 'session-not-shown', { pid, ...describeFault(error) }),
  });
  return {
    stop: () => {
      showing.stop();
      claude.stop();
    },
  };
}

// Every word below is from a list in the code of m-control: never a path, a folder or a title.

export function tellNotice(log: Pick<Log, 'write'>, notice: ClaudeNotice) {
  if (notice.about === 'folder') {
    const level = notice.is === 'network' ? 'warn' : 'info';
    return log.write(level, 'claude-folder', { is: notice.is });
  }
  if (notice.about === 'session-log')
    return log.write('warn', 'session-log-not-read', {
      is: notice.is,
      pid: notice.pid,
    });
  const isFine = notice.is === 'ready' || notice.is === 'off';
  log.write(isFine ? 'info' : 'warn', 'start-times', {
    is: notice.is,
    ...('pid' in notice && { helper: notice.pid }),
  });
}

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
