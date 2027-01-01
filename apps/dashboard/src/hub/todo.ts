import { Component, inject, input } from '@angular/core';
import { Hub } from './hub';
import { type Todo, commandFor } from './words';

/** What to do, with its commands. Every command on the page is shown by this. */
@Component({
  selector: 'mc-todo',
  template: `
    @for (part of parts(); track $index) {
      @if ($odd) {
        <code>{{ commandFor(part, isDemo()) }}</code>
      } @else {
        <span>{{ part }}</span>
      }
    }
  `,
})
export class TodoText {
  readonly parts = input.required<Todo>();
  protected readonly isDemo = inject(Hub).isDemo;
  protected readonly commandFor = commandFor;
}
