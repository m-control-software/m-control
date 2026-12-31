import { Component, computed, inject } from '@angular/core';
import { Now } from '../now';
import { timeOfDay } from '../time';

/** The time of day. */
@Component({
  selector: 'mc-clock',
  host: { class: 'clock' },
  template: `{{ time() }}`,
})
export class Clock {
  private readonly now = inject(Now).now;
  protected readonly time = computed(() => timeOfDay(this.now()));
}
