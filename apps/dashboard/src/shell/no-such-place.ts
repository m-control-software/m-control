import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BOARD } from './places';

/** For an address that names no place of the page. */
@Component({
  selector: 'mc-no-such-place',
  imports: [RouterLink],
  template: `
    <div class="says">
      <h2>No such place</h2>
      <p>
        The address of this page ends with a place that m-control does not have.
      </p>
      <a class="btn" [routerLink]="board">Go to the board</a>
    </div>
  `,
})
export class NoSuchPlace {
  protected readonly board = BOARD;
}
