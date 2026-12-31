import type { SessionFiles } from '../src/claude-registry';
import { claudeRegistry } from '../src/claude-registry';
import { type Fault, Sources } from '../src/index';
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
  readonly clock = new FakeClock();
  /** By name. A function is asked each time. null: no folder. */
  folder: Record<string, unknown> | null = {};
  /** The start time of each process that is there. */
  running: Record<number, Started> = {};
  isStartingNow = false;
  /** Every file that was read. */
  opened: string[] = [];
  listings = 0;
  questions: number[][] = [];
  private isOpen = false;

  readonly source = (platform: NodeJS.Platform = 'win32') =>
    claudeRegistry({
      files: this,
      processes: this,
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
