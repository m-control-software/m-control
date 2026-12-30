import { Component, computed, inject } from '@angular/core';
import { Hub } from './hub';
import { boardWords } from './words';

/**
 * In the area of the board, until B-125 draws tiles there: how much the hub knows. It says nothing
 * while the page is not live. The lane says why then, and an old count would look like a new one.
 */
@Component({
  selector: 'mc-board-says',
  template: `
    @if (words(); as says) {
      <p class="board-is">{{ says.is }}</p>
      <p class="board-more">{{ says.more }}</p>
    }
  `,
})
export class BoardSays {
  private readonly hub = inject(Hub);
  protected readonly words = computed(() =>
    this.hub.state().is === 'live'
      ? boardWords(this.hub.sessions().length, this.hub.devices().length)
      : null
  );
}
