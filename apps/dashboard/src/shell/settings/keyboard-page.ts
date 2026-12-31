import { Component } from '@angular/core';
import { KEYS } from './keys';

/** Every key that works. */
@Component({
  selector: 'mc-keyboard-page',
  host: { class: 'page', role: 'region', 'aria-label': 'Keyboard' },
  template: `
    <header><h2>Keyboard</h2></header>
    <dl class="keys">
      @for (one of keys; track one.key) {
        <div>
          <dt>{{ one.key }}</dt>
          <dd>{{ one.does }}</dd>
        </div>
      }
    </dl>
  `,
})
export class KeyboardPage {
  protected readonly keys = KEYS;
}
