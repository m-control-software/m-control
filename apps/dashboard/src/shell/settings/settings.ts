import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { Places } from '../places';
import { SECTIONS } from './sections';

/** The settings: the sections on the left, and the page of one of them. A choice applies at once. */
@Component({
  selector: 'mc-settings',
  imports: [RouterLink, RouterOutlet],
  host: { '(document:keydown.escape)': 'leave($event)' },
  template: `
    <nav class="sections" aria-label="Settings">
      <h2>Settings</h2>
      <div #list class="sections-list">
        @for (section of sections; track section.at) {
          <!-- In the place of the one before, so that the back button leads out of the settings. -->
          <a
            class="pick"
            [class.is-open]="places.now() === section.at"
            [attr.aria-current]="places.now() === section.at ? 'page' : null"
            [routerLink]="section.at"
            [replaceUrl]="true"
            >{{ section.name }}</a
          >
        }
      </div>
      <a class="btn is-line" [routerLink]="places.under()">Close</a>
    </nav>
    <router-outlet />
  `,
})
export class Settings {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  protected readonly places = inject(Places);
  protected readonly sections = SECTIONS;
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');

  constructor() {
    const destroyed = inject(DestroyRef);
    // Where the list scrolls, the open section is in view: from the start, and in every window. After a
    // change of the section the focus brings it there.
    afterNextRender(() => {
      const list = this.list().nativeElement;
      const watch = new ResizeObserver(() =>
        list
          .querySelector('[aria-current]')
          ?.scrollIntoView?.({ block: 'nearest' })
      );
      watch.observe(list);
      destroyed.onDestroy(() => watch.disconnect());
    });
  }

  /** Not when something that lies over the settings has taken the key. */
  protected leave(event: Event) {
    if (event.defaultPrevented) return;
    // Wherever the focus is, it goes to the way back into the settings: see Shell.
    const { activeElement } = this.document;
    if (activeElement instanceof HTMLElement) activeElement.blur();
    void this.router.navigateByUrl(this.places.under());
  }
}
