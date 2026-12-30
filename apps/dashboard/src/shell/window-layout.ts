import {
  DestroyRef,
  DOCUMENT,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { layoutFor } from '@m-control/tokens';

/** The layout of the page: it follows the window, and holds at a border (packages/tokens). */
@Injectable({ providedIn: 'root' })
export class WindowLayout {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView!;
  private readonly now = signal(this.choose());
  readonly current = this.now.asReadonly();

  constructor() {
    const follow = () => this.now.set(this.choose(this.now()));
    this.window.addEventListener('resize', follow);
    inject(DestroyRef).onDestroy(() =>
      this.window.removeEventListener('resize', follow)
    );
  }

  private choose(current?: ReturnType<typeof layoutFor>) {
    const { innerWidth, innerHeight } = this.window;
    const layout = layoutFor(innerWidth, innerHeight, current);
    // On the root: every size of the tokens comes from there.
    this.document.documentElement.dataset['layout'] = layout.id;
    return layout;
  }
}
