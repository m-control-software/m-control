import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Appearance, type Brightness } from './appearance';
import { Icon } from './icon';
import { BOARD, SETTINGS } from './places';

const CHOICES: { is: Brightness; name: string }[] = [
  { is: 'system', name: 'System' },
  { is: 'dark', name: 'Dark' },
  { is: 'light', name: 'Light' },
];

/**
 * The settings, with the one section and the one row that work so far. B-111 brings the rest. A choice
 * applies at once.
 */
@Component({
  selector: 'mc-settings',
  imports: [Icon, RouterLink],
  host: { '(document:keydown.escape)': 'leave($event)' },
  template: `
    <nav class="sections" aria-label="Settings">
      <h2>Settings</h2>
      <a class="pick is-open" aria-current="page" [routerLink]="here"
        >Appearance</a
      >
      <a class="btn is-line" [routerLink]="board">Close</a>
    </nav>
    <section class="page">
      <header>
        <h2>Appearance</h2>
        <span>This screen only</span>
      </header>
      <h3 id="brightness">Brightness</h3>
      <div class="choices" role="radiogroup" aria-labelledby="brightness">
        @for (choice of choices; track choice.is) {
          <button
            class="pick"
            type="button"
            role="radio"
            [attr.aria-checked]="brightness() === choice.is"
            (click)="appearance.choose(choice.is)"
          >
            {{ choice.name }}
            @if (brightness() === choice.is) {
              <svg mcIcon="done"></svg>
            }
          </button>
        }
      </div>
    </section>
  `,
})
export class Settings {
  private readonly router = inject(Router);
  protected readonly appearance = inject(Appearance);
  protected readonly brightness = this.appearance.brightness;
  protected readonly choices = CHOICES;
  protected readonly board = BOARD;
  protected readonly here = SETTINGS;

  /** Not when something that lies over the settings has taken the key. */
  protected leave(event: Event) {
    if (!event.defaultPrevented) void this.router.navigateByUrl(BOARD);
  }
}
