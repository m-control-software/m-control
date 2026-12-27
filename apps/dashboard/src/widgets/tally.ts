import { Component, input, linkedSignal } from '@angular/core';

@Component({
  selector: 'mc-tally',
  template: '<button (click)="add()">Tally: {{ count() }}</button>',
})
export class Tally {
  readonly start = input.required<number>();
  protected readonly count = linkedSignal(() => this.start());

  protected add(): void {
    this.count.update((n) => n + 1);
  }
}
