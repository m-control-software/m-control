import { Component, effect, inject, untracked } from '@angular/core';
import { FONTS, THEMES } from '@m-control/tokens';
import { Hub } from '../../hub/hub';
import { Appearance, CHOICES, type Look } from '../appearance';
import { Fonts } from '../fonts';
import { Icon } from '../icon';

const NAMES: { [K in 'brightness' | 'motion']: Record<Look[K], string> } = {
  brightness: { system: 'System', dark: 'Dark', light: 'Light' },
  motion: { full: 'Full', reduced: 'Reduced' },
};

/** The look of this screen: theme, brightness, font and motion. */
@Component({
  selector: 'mc-appearance-page',
  imports: [Icon],
  host: { class: 'page', role: 'region', 'aria-label': 'Appearance' },
  template: `
    <header>
      <h2>Appearance</h2>
      <span>This screen only</span>
    </header>
    <div class="cols">
      <div>
        <h3 id="theme">Theme</h3>
        <div class="themes" role="radiogroup" aria-labelledby="theme">
          @for (one of choices.theme; track one) {
            <button
              class="pick theme"
              type="button"
              role="radio"
              [attr.data-theme]="one"
              [attr.aria-checked]="look.theme() === one"
              (click)="look.choose('theme', one)"
            >
              <span class="theme-colours"><i></i><i></i><i></i></span>
              <span class="theme-name">{{ themes[one].name }}</span>
              @if (look.theme() === one) {
                <svg class="theme-check" mcIcon="done"></svg>
              }
            </button>
          }
        </div>
      </div>
      <div>
        <h3 id="brightness">Brightness</h3>
        <div class="choices" role="radiogroup" aria-labelledby="brightness">
          @for (one of choices.brightness; track one) {
            <button
              class="pick"
              type="button"
              role="radio"
              [attr.aria-checked]="look.brightness() === one"
              (click)="look.choose('brightness', one)"
            >
              {{ names.brightness[one] }}
              @if (look.brightness() === one) {
                <svg mcIcon="done"></svg>
              }
            </button>
          }
        </div>
        <h3 id="font">Font</h3>
        <div class="choices" role="radiogroup" aria-labelledby="font">
          @for (one of choices.font; track one) {
            <!-- In its own letters as soon as they are there. Before that it would have none. -->
            <button
              class="pick"
              type="button"
              role="radio"
              [attr.data-font]="named().has(one) ? one : null"
              [attr.aria-checked]="look.font() === one"
              (click)="look.choose('font', one)"
            >
              {{ fonts[one].name }}
              @if (look.font() === one) {
                <svg mcIcon="done"></svg>
              }
            </button>
          }
        </div>
        <h3 id="motion">Motion</h3>
        <div class="choices is-two" role="radiogroup" aria-labelledby="motion">
          @for (one of choices.motion; track one) {
            <button
              class="pick"
              type="button"
              role="radio"
              [attr.aria-checked]="look.motion() === one"
              (click)="look.choose('motion', one)"
            >
              {{ names.motion[one] }}
              @if (look.motion() === one) {
                <svg mcIcon="done"></svg>
              }
            </button>
          }
        </div>
        @if (look.systemIsStill()) {
          <p>The system asks for less motion, so nothing moves with either.</p>
        }
      </div>
    </div>
  `,
})
export class AppearancePage {
  private readonly loader = inject(Fonts);
  protected readonly look = inject(Appearance);
  protected readonly named = this.loader.named;
  protected readonly choices = CHOICES;
  protected readonly names = NAMES;
  protected readonly themes = THEMES;
  protected readonly fonts = FONTS;

  constructor() {
    // The files come from the hub. It is asked again for what did not come whenever it is heard.
    const { heard } = inject(Hub);
    effect(() => {
      heard();
      untracked(() => void this.loader.loadNames());
    });
  }
}
