import { Component, computed, inject } from '@angular/core';
import { BoardSays } from '../hub/board-says';
import { Hub } from '../hub/hub';
import { TodoText } from '../hub/todo';
import { wordsFor } from '../hub/words';

/**
 * The place of the board. Until B-125 brings the tiles, it says why there are none. While the hub does
 * not answer it says nothing: the lane does.
 */
@Component({
  selector: 'mc-board',
  imports: [BoardSays, TodoText],
  template: `
    <div class="says" role="status">
      @if (words(); as says) {
        @if (isSignedIn()) {
          <mc-board-says />
          <p class="says-small">{{ says.is }}</p>
        } @else {
          <p class="says-title">{{ says.is }}</p>
          @if (says.todo; as todo) {
            <p><mc-todo [parts]="todo" /></p>
          }
        }
      }
    </div>
  `,
})
export class Board {
  private readonly state = inject(Hub).state;
  protected readonly isSignedIn = computed(() => this.state().is === 'live');
  protected readonly words = computed(() => wordsFor(this.state()));
}
