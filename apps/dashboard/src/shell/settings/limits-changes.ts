import { computed, effect, inject, Injectable, signal } from '@angular/core';
import type { ChangeResult, LimitsChange } from '../../hub/change-settings';
import { Hub } from '../../hub/hub';
import type { WaitLimits } from '../../tile/words';
import { type LimitName, nextLimit } from './limits';

/**
 * The two limits as somebody changes them. What was chosen is shown at once, and the rest is what
 * the stream says: an answer only ends the wish.
 *
 * One request at a time, for both limits together. Side by side, the change of one limit could meet the
 * one of the other in the hub and be refused, and the page would blame another screen for it.
 */
@Injectable()
export class LimitsChanges {
  private readonly hub = inject(Hub);
  /** What the hub was asked for, and has not answered. null: nothing. */
  private readonly asked = signal<LimitsChange | null>(null);
  /** What was chosen after that. It goes with the next request. */
  private readonly waiting = signal<LimitsChange>({});
  private readonly failure = signal<Exclude<ChangeResult, 'ok'> | null>(null);

  /** null: the hub has said none, or nothing of this hub is known now. */
  readonly limits = computed<WaitLimits | null>(() => {
    const settings = this.hub.settings();
    if (settings === null) return null;
    const { alertMin, takeoverMin } = settings;
    return { alertMin, takeoverMin, ...this.asked(), ...this.waiting() };
  });
  readonly canChange = computed(() => !this.hub.isOld());
  /** What came of the last change, until the next one. null: there is nothing to say. */
  readonly trouble = this.failure.asReadonly();

  constructor() {
    // Then the page says that, and after it the limits are the ones that the hub has.
    effect(() => {
      if (this.hub.isOld()) this.failure.set(null);
    });
  }

  /** One step from what was chosen last, also when the page has not shown that yet. */
  step(name: LimitName, direction: -1 | 1): void {
    const limits = this.limits();
    const next = limits && nextLimit(limits, name, direction);
    if (next === null || !this.canChange()) return;
    this.failure.set(null);
    this.waiting.update((change) => ({ ...change, [name]: next }));
    if (this.asked() === null) void this.ask();
  }

  /** Goes on also when the section is closed: what was shown as chosen has to get to the hub. */
  private async ask(): Promise<void> {
    while (Object.keys(this.waiting()).length > 0) {
      const change = this.waiting();
      this.asked.set(change);
      this.waiting.set({});
      const result = await this.hub.changeSettings(change);
      if (result === 'ok') continue;
      // It was chosen next to limits that are not true.
      this.waiting.set({});
      this.failure.set(result);
    }
    this.asked.set(null);
  }
}
