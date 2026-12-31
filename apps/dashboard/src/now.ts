import { DestroyRef, Injectable, inject, signal } from '@angular/core';

/**
 * The one clock of the page. Everything that says a time or for how long something lasts reads this one,
 * so that two of them never say another number at the same moment.
 *
 * It asks for the time once a second and never counts, so it is right within a second after the machine
 * has slept.
 */
@Injectable({ providedIn: 'root' })
export class Now {
  private readonly clock = signal(Date.now());
  readonly now = this.clock.asReadonly();

  constructor() {
    const ticks = setInterval(() => this.read(), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(ticks));
  }

  /** At once, for who has just found something out and says since when. */
  read(): void {
    this.clock.set(Date.now());
  }
}
