import { Component, input } from '@angular/core';
import type { Todo } from './words';

/** What to do, with its commands. */
@Component({
  selector: 'mc-todo',
  template: `
    @for (part of parts(); track $index) {
      @if ($odd) {
        <code>{{ part }}</code>
      } @else {
        <span>{{ part }}</span>
      }
    }
  `,
})
export class TodoText {
  readonly parts = input.required<Todo>();
}
