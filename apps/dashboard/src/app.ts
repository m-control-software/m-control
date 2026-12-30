import {
  Component,
  InjectionToken,
  computed,
  inject,
  signal,
} from '@angular/core';
import type { SignInState } from './hub/visit';

/** What the page needs from outside. main.ts gives the real ones, and a test its own. */
export const VERSION = new InjectionToken<string>('the version of the hub');
export const VISIT = new InjectionToken<() => Promise<SignInState>>(
  'who this browser is'
);

/** What the page says: how things are, and what to do, with the command for it. */
interface Words {
  is: string;
  todo?: [before: string, command: string, after: string];
}

const SIGN_IN: Words['todo'] = ['Run ', 'mctl hub open', ' in a terminal.'];

const dayOf = (since: string) => {
  const day = new Date(since);
  const isThisYear = day.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(day);
};

export function wordsFor(state: SignInState): Words {
  switch (state.is) {
    case 'signed-in':
      return {
        // A time that somebody has changed in the storage is no reason to say nothing.
        is: Number.isNaN(Date.parse(state.since))
          ? 'Signed in.'
          : `Signed in since ${dayOf(state.since)}.`,
      };
    case 'not-signed-in':
      return {
        is: state.wasBefore
          ? 'Not signed in. This browser was signed in before, but the hub does not know it now.'
          : 'Not signed in.',
        todo: SIGN_IN,
      };
    case 'code-refused':
      return {
        is: 'That code is used up or older than a minute.',
        todo: ['Run ', 'mctl hub open', ' again.'],
      };
    case 'sign-in-failed':
      return {
        is: 'The hub could not sign this browser in.',
        todo: ['', 'mctl hub status', ' says why.'],
      };
    case 'no-answer':
      return {
        is: 'The hub does not answer.',
        todo: ['Start it: ', 'mctl hub start', ''],
      };
  }
}

/**
 * The one screen of this part, until the shell of B-124 takes its place. Its styles are in
 * styles.css: the content policy refuses the ones of a component.
 */
@Component({
  selector: 'mc-app',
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
            <p class="door-todo">
              {{ todo[0] }}<code>{{ todo[1] }}</code
              >{{ todo[2] }}
            </p>
          }
        }
      </div>
    </main>
  `,
})
export class App {
  protected readonly version = inject(VERSION);
  /** null until it is known. That takes five seconds at most. */
  private readonly state = signal<SignInState | null>(null);
  protected readonly words = computed(() => {
    const state = this.state();
    return state && wordsFor(state);
  });

  constructor() {
    void inject(VISIT)().then((state) => this.state.set(state));
  }
}
