import { Component, DestroyRef, inject, signal } from '@angular/core';

/**
 * As the language of the browser writes it: "14:32", "2:32 PM". A new format each time, because one
 * keeps the time zone in which it was made, and a laptop travels.
 */
const read = () =>
  new Intl.DateTimeFormat(undefined, { timeStyle: 'short' }).formatToParts(
    Date.now()
  );
type Parts = ReturnType<typeof read>;
const textOf = (parts: Parts) => parts.map(({ value }) => value).join('');

/**
 * The time of day. It asks the clock at every tick and never counts them, so it is right within a
 * second after the machine has slept.
 */
@Component({
  selector: 'mc-clock',
  host: { class: 'clock' },
  template: `@for (part of parts(); track $index) {
    <span [class.clock-half]="part.type === 'dayPeriod'">{{ part.value }}</span>
  }`,
})
export class Clock {
  protected readonly parts = signal(read(), {
    equal: (a, b) => textOf(a) === textOf(b),
  });

  constructor() {
    const ticks = setInterval(() => this.parts.set(read()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(ticks));
  }
}
