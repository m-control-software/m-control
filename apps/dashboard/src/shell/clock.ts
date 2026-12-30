import { Component, DestroyRef, inject, signal } from '@angular/core';
import { timeOfDay } from '../time';

/**
 * The time of day. It asks the clock at every tick and never counts them, so it is right within a
 * second after the machine has slept.
 */
@Component({
  selector: 'mc-clock',
  host: { class: 'clock' },
  template: `{{ time() }}`,
})
export class Clock {
  protected readonly time = signal(timeOfDay(Date.now()));

  constructor() {
    const ticks = setInterval(() => this.time.set(timeOfDay(Date.now())), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(ticks));
  }
}
