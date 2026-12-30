import { Component, InjectionToken, computed, inject } from '@angular/core';
import { BoardSays } from './hub/board-says';
import { Hub } from './hub/hub';
import { HubGone } from './hub/hub-gone';
import { Notices, NoticesOpen } from './hub/notices';
import { TodoText } from './hub/todo';
import { wordsFor } from './hub/words';

/** What the page needs from outside. main.ts gives the real one, and a test its own. */
export const VERSION = new InjectionToken<string>('the version of the hub');

/**
 * The one screen of this part, until the shell of B-124 takes its place. Its styles are in
 * styles.css: the content policy refuses the ones of a component.
 */
@Component({
  selector: 'mc-app',
  imports: [BoardSays, HubGone, Notices, NoticesOpen, TodoText],
  template: `
    <main class="door">
      <h1 class="door-logo">
        <picture>
          <source
            srcset="brand/logo-on-dark.svg"
            media="(prefers-color-scheme: dark)"
          />
          <img src="brand/logo-on-light.svg" alt="m-control" />
        </picture>
      </h1>
      <p class="door-version">{{ version }}</p>
      <div class="door-state" role="status">
        @if (words(); as says) {
          <p>{{ says.is }}</p>
          @if (says.todo; as todo) {
            <p><mc-todo [parts]="todo" /></p>
          }
        }
      </div>
      <!-- Without places of their own: those come with the shell. -->
      <mc-hub-gone />
      <mc-board-says />
      <mc-notices />
      <mc-notices-open />
    </main>
  `,
})
export class App {
  protected readonly version = inject(VERSION);
  private readonly hub = inject(Hub);
  protected readonly words = computed(() => wordsFor(this.hub.state()));
}
