import type { Clock } from './sources';

interface Request {
  begin(): Promise<void>;
  giveUp(): void;
}

/**
 * Runs one thing at a time, and the others wait in a line. What hangs keeps its place until it returns,
 * because a read of a file cannot be taken back. It costs that one place, and everybody else has an answer.
 */
export class OneAtATime {
  private open: Request | null = null;
  /** What is open was given up, and has not returned yet. */
  private hangs = false;
  private isStopped = false;
  private line: Request[] = [];

  constructor(
    private readonly clock: Clock,
    /** From the moment when it is asked for, so the time in the line counts. */
    private readonly limitMs: number,
    private readonly mostWaiting: number
  ) {}

  /** `busy`: it never began. `late`: it began, and nobody waits for it any more. */
  run<T>(
    act: (signal: AbortSignal) => Promise<T>
  ): Promise<T | 'busy' | 'late'> {
    const isFull = this.open !== null && this.line.length >= this.mostWaiting;
    if (this.isStopped || this.hangs || isFull) return Promise.resolve('busy');
    return new Promise((resolve, reject) => {
      const abort = new AbortController();
      let hasBegun = false;
      const giveUp = () => {
        cancelLimit();
        abort.abort();
        resolve(hasBegun ? 'late' : 'busy');
      };
      // The oldest request is the one that is open, so nobody in the line can be late before it.
      const cancelLimit = this.clock.after(this.limitMs, () => {
        giveUp();
        this.hangs = true;
        // They would wait for this one.
        this.emptyLine();
      });
      const request: Request = {
        giveUp,
        async begin() {
          hasBegun = true;
          // After it was given up, this changes nothing.
          await act(abort.signal).then(resolve, reject);
          cancelLimit();
        },
      };
      this.line.push(request);
      if (this.open === null) void this.next();
    });
  }

  /** For good. */
  stop(): void {
    this.isStopped = true;
    this.open?.giveUp();
    this.emptyLine();
  }

  private emptyLine(): void {
    for (const request of this.line.splice(0)) request.giveUp();
  }

  private async next(): Promise<void> {
    while (this.line.length > 0) {
      this.open = this.line.shift()!;
      await this.open.begin();
      this.open = null;
      this.hangs = false;
    }
  }
}
