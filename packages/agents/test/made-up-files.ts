import type { RegistryOf, SessionFiles } from '../src/claude-registry';
import { claudeRegistry } from '../src/claude-registry';
import type { LogFiles, LogNotRead } from '../src/claude-logs';
import { type Fault, Sources } from '../src/index';
import type { Patience } from '../src/patience';
import type { Processes, Started } from '../src/processes';
import { FakeClock } from './fake-clock';
import { HUB, START } from './readings';

/** What one session file says. */
export const says = (change: Record<string, unknown> = {}) => ({
  sessionId: 'a',
  cwd: '/work/shop',
  entrypoint: 'cli',
  procStart: START,
  status: 'busy',
  statusUpdatedAt: Date.parse('2026-12-31T07:59:00Z'),
  ...change,
});

/**
 * A folder and the processes of a machine that is made up, behind the real reader. It notes what is
 * opened, and does not allow two files at once.
 */
export class MadeUp implements SessionFiles, Processes {
  /** Two of them can have one, as two profiles of a hub. */
  clock = new FakeClock();
  /** By name. A function is asked each time. null: no folder. */
  folder: Record<string, unknown> | null = {};
  /** The start time of each process that is there. */
  running: Record<number, Started> = {};
  isStartingNow = false;
  /** Two of them can share one, as two profiles of a hub. */
  patience?: Patience;
  /** Every file that was read. */
  opened: string[] = [];
  listings = 0;
  questions: number[][] = [];
  /** The log of each session, by its id. A function is asked each time. */
  logs: Record<string, string | (() => unknown)> = {};
  logsLookedAt = 0;
  /** The id of every session whose log was read. */
  logsRead: string[] = [];
  logsNotRead: [number, LogNotRead][] = [];
  /** By name of a file or id of a session: what a read of it waits for. */
  hangs: Record<string, Promise<void>> = {};
  private isOpen = false;

  readonly source = (
    platform: NodeJS.Platform = 'win32',
    of: Partial<
      Pick<RegistryOf, 'name' | 'profile' | 'label' | 'conversations'>
    > = {}
  ) =>
    claudeRegistry({
      name: 'claude',
      profile: 'default',
      label: null,
      conversations: null,
      ...of,
      files: this,
      logs: this.logFiles,
      onLogNotRead: (pid, because) => this.logsNotRead.push([pid, because]),
      processes: this,
      patience: this.patience,
      clock: this.clock,
      platform,
      homes: ['/home/somebody'],
    });

  /** One file for a process that runs. */
  session(pid: number, change: Record<string, unknown> = {}): void {
    this.running[pid] = START;
    this.folder = { ...this.folder, [`${pid}.json`]: says(change) };
  }
  remove(pid: number): void {
    delete this.folder?.[`${pid}.json`];
  }

  names = async () => {
    this.listings += 1;
    return this.folder && Object.keys(this.folder);
  };
  look = async (name: string) => {
    const content = this.folder?.[name];
    if (content === undefined || content === 'a link') return null;
    return { bytes: textOf(content).length };
  };
  read = async (name: string, signal: AbortSignal) => {
    if (name.endsWith('.key')) throw new Error(`${name} was opened`);
    if (name in this.hangs) await this.hangs[name];
    if (this.isOpen) throw new Error('two files are open');
    this.opened.push(name);
    this.isOpen = true;
    try {
      // No turn of the loop: a whole read is done before the clock goes on.
      await null;
      const content = this.folder?.[name];
      if (typeof content === 'function') return await content(signal);
      return content === undefined ? null : textOf(content);
    } finally {
      this.isOpen = false;
    }
  };

  /** All in one folder. */
  readonly logFiles: LogFiles = {
    folders: async () => ['shop'],
    look: async (_folder, name) => {
      this.logsLookedAt += 1;
      const content = this.logs[name.slice(0, -'.jsonl'.length)];
      if (content === undefined) return null;
      const bytes = typeof content === 'string' ? content.length : Infinity;
      // It is the only one of its name, so nobody has to look for a newer one.
      return { isFile: true, bytes, changedAt: Infinity };
    },
    readEnd: async (_folder, name) => {
      const id = name.slice(0, -'.jsonl'.length);
      if (id in this.hangs) await this.hangs[id];
      if (this.isOpen) throw new Error('two files are open');
      this.logsRead.push(id);
      this.isOpen = true;
      try {
        await null;
        const content = this.logs[id];
        const text = typeof content === 'function' ? content() : content;
        return { text: String(await text), isWhole: true };
      } finally {
        this.isOpen = false;
      }
    },
  };

  isThere = (pid: number) => Object.hasOwn(this.running, pid);
  started = async (pids: readonly number[]) => {
    this.questions.push([...pids]);
    if (this.isStartingNow) return new Map();
    return new Map(pids.map((pid) => [pid, this.running[pid] ?? null]));
  };
  isStarting = () => this.isStartingNow;

  /** The sources of a hub over this one, started. */
  watched(platform?: NodeJS.Platform) {
    const faults: Fault[] = [];
    const sources = new Sources({
      hubId: HUB,
      sources: [this.source(platform)],
      clock: this.clock,
      onFault: (fault) => faults.push(fault),
    });
    sources.start();
    return {
      faults,
      sources,
      /** What the tiles say, after so many ms. `?`: not verified. */
      after: async (ms: number) => {
        await this.clock.pass(ms);
        await this.clock.pass(0);
        return sources
          .sessions()
          .map(({ status, verified }) => status + (verified ? '' : '?'));
      },
    };
  }
}

const textOf = (content: unknown) =>
  typeof content === 'string' ? content : (JSON.stringify(content) ?? '');
