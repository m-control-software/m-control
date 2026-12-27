import { Component, input } from '@angular/core';

@Component({
  selector: 'mc-note',
  template: '<p class="note-widget">Note: {{ text() }}</p>',
})
export class Note {
  readonly text = input.required<string>();
}
