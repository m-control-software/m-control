import type { Clock } from '../src/sources';
import { EIGHT } from './readings';

/** Lets everything run that waits for a promise and not for a timer. */
const settle = () => new Promise<void>((done) => setImmediate(done));

/** Both clocks and the timers, moved only by the test. Nothing here really waits. */
export class FakeClock implements Clock {
  private day = EIGHT;
  private forward = 5000;
  private readonly timers = new Map<object, { at: number; act: () => void }>();

  wall = () => this.day;
  elapsed = () => this.forward;
  after = (ms: number, act: () => void) => {
    const timer = {};
    this.timers.set(timer, { at: this.forward + ms, act });
    return () => {
      this.timers.delete(timer);
    };
  };

  get waiting(): number {
    return this.timers.size;
  }

  /** Time goes on, and every timer that is due runs at its own moment. */
  async pass(ms: number): Promise<void> {
    const end = this.forward + ms;
    await settle();
    for (;;) {
      const [next] = [...this.timers]
        .filter(([, { at }]) => at <= end)
        .sort(([, a], [, b]) => a.at - b.at);
      if (!next) break;
      const [timer, { at, act }] = next;
      this.timers.delete(timer);
      // One that is late because the thread was busy runs now.
      this.move(Math.max(0, at - this.forward));
      act();
      await settle();
    }
    this.move(end - this.forward);
  }

  /** The thread was busy for so long: time went on, and no timer has run yet. */
  busy(ms: number): void {
    this.move(ms);
  }

  /** Somebody or something sets the clock of the day. */
  set(ms: number): void {
    this.day += ms;
  }

  /** As on Linux: the clock that runs forward stands still, and so do the timers. */
  sleep(ms: number): void {
    this.set(ms);
  }

  private move(ms: number): void {
    this.day += ms;
    this.forward += ms;
  }
}
