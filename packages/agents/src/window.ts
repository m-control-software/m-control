import type { SessionActed } from '@m-control/contracts';
import type { Clock } from './clock';
import { isFileTime } from './processes';
import type { Child, StartChild } from './start-times';

// What is said to the PowerShell that shows a window or opens a folder on Windows, and how its one
// answer is read. Each request has one of its own, which ends by itself. The scripts are in
// node/window.ts.

/** Of the words of the contract, what the helper can say. The others are of the hub. */
const OUTCOMES = [
  'shown',
  'behind',
  'asked',
  'not-found',
  'no-folder',
  'not-local',
  'ended',
  'failed',
] as const satisfies readonly SessionActed['outcome'][];
const PROGRAMS = [
  'windows-terminal',
  'vscode',
  'desktop',
  'console',
  'other',
  'file-manager',
] as const satisfies readonly NonNullable<SessionActed['program']>[];

/** What came of it: words from lists, and nothing that the helper has seen. */
export interface Shown {
  /** `late` is no word of the helper: it was ended before it said one. */
  readonly outcome: (typeof OUTCOMES)[number] | 'late';
  readonly program: SessionActed['program'];
}

const FAILED: Shown = { outcome: 'failed', program: null };
/** It can have brought the window before it was ended, so nobody may say that it did not work. */
const LATE: Shown = { outcome: 'late', program: null };

/** More than a helper ever needs. After it, it is ended. */
const LIMIT_MS = 10_000;
/** Longer than any answer. */
const LONGEST = 64;
const ANSWER = new RegExp(
  `^(${OUTCOMES.join('|')}) (${PROGRAMS.join('|')}|-)\\r?\\n$`
);

/** The process of a session: a PID alone names none. */
export interface SessionProcess {
  readonly pid: number;
  /** A FILETIME, as text. */
  readonly startTime: string;
}

/** Shows windows on the screen of this computer. It never throws, and takes ten seconds at most. */
export interface Windows {
  show(process: SessionProcess): Promise<Shown>;
  openFolder(folder: string): Promise<Shown>;
  /** Ends the helper that runs, and waits for nothing. */
  stop(): void;
}

/** One helper for each request. Whoever asks sees to it that there is one at a time. */
export class WindowHelpers implements Windows {
  private readonly running = new Set<() => void>();
  private isStopped = false;

  constructor(
    private readonly given: {
      readonly clock: Clock;
      readonly showWindow: StartChild;
      readonly openFolder: StartChild;
    }
  ) {}

  show({ pid, startTime }: SessionProcess): Promise<Shown> {
    const isRight =
      Number.isSafeInteger(pid) &&
      pid > 0 &&
      /^\d{1,20}$/.test(startTime) &&
      isFileTime(startTime);
    return isRight
      ? this.ask(this.given.showWindow, `${pid} ${startTime}`)
      : Promise.resolve(FAILED);
  }

  openFolder(folder: string): Promise<Shown> {
    // It is one line of the input, so nothing in it may end the line.
    return mayBeOpened(folder)
      ? this.ask(this.given.openFolder, folder)
      : Promise.resolve({ outcome: 'no-folder', program: null });
  }

  stop(): void {
    this.isStopped = true;
    for (const end of [...this.running]) end();
  }

  private ask(start: StartChild, line: string): Promise<Shown> {
    if (this.isStopped) return Promise.resolve(FAILED);
    return new Promise((resolve) => {
      let child: Child | null = null;
      let said = '';
      const end = (shown: Shown) => {
        if (!this.running.delete(giveUp)) return;
        cancelLimit();
        child?.end();
        resolve(shown);
      };
      const giveUp = () => end(FAILED);
      this.running.add(giveUp);
      const cancelLimit = this.given.clock.after(LIMIT_MS, () => end(LATE));
      try {
        child = start({
          text: (chunk) => {
            said += chunk;
            if (said.length > LONGEST) giveUp();
          },
          // Only now it has said all that it had to say, and one line is all that counts.
          gone: () => end(readAnswer(said)),
        });
        // It was gone at once.
        if (this.running.has(giveUp)) child.write(`${line}\n`);
      } catch {
        // No Windows folder, or no more programs. What was thrown can have a path, so nobody hears of it.
        giveUp();
      }
    });
  }
}

/** One line of two words from the lists, and anything else is none. */
export function readAnswer(text: string): Shown {
  const [, outcome, program] = ANSWER.exec(text) ?? [];
  if (outcome === undefined) return FAILED;
  return {
    outcome: outcome as Shown['outcome'],
    program: program === '-' ? null : (program as Shown['program']),
  };
}

/** Longer than any path of Windows. */
const LONGEST_PATH = 32_767;

/**
 * Whether a folder may be handed to the helper, as far as its text says. It is not looked up here: a drive
 * that does not answer would take one of the four threads that Node has for files. The helper does that.
 */
export const mayBeOpened = (folder: string): boolean =>
  folder.length <= LONGEST_PATH &&
  // A drive letter, or a path on a network, which the helper calls by its name.
  /^([A-Za-z]:[\\/]|[\\/]{2})/.test(folder) &&
  // eslint-disable-next-line no-control-regex -- it is what is looked for
  !/[\u0000-\u001f\u007f-\u009f\u2028\u2029"]/.test(folder);
