import { Component, computed, inject } from '@angular/core';
import { Now } from '../now';
import { Hub } from './hub';
import { TodoText } from './todo';
import { goneWords } from './words';

/**
 * For the top of the lane: the hub does not answer, and since when. Without anything to say it takes no
 * room. The place is always there, because a screen reader tells only what comes into one that is.
 */
@Component({
  selector: 'mc-hub-gone',
  imports: [TodoText],
  template: `
    <div class="gone" role="status" aria-atomic="false">
      @if (words(); as says) {
        <h2 class="gone-head">Can’t tell</h2>
        <div class="gone-box">
          <p class="gone-is">{{ says.is }}</p>
          @if (says.more; as more) {
            <!-- It changes every few seconds. Nobody wants to be told each time. -->
            <p aria-live="off">{{ more }}</p>
          }
        </div>
        @if (says.todo; as todo) {
          <p class="gone-todo"><mc-todo [parts]="todo" /></p>
        }
      }
    </div>
  `,
})
export class HubGone {
  private readonly hub = inject(Hub);
  private readonly now = inject(Now).now;
  protected readonly words = computed(() =>
    this.hub.state().is === 'silent'
      ? goneWords(this.hub.heard(), this.now(), this.hub.sessions().length > 0)
      : null
  );
}
