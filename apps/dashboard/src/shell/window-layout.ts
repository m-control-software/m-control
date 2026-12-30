import {
  DestroyRef,
  DOCUMENT,
  effect,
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
    // On the root: every size of the tokens comes from there. As an effect, so that it changes
    // together with the parts of the shell, and no frame has the one without the other.
    effect(() => {
      this.document.documentElement.dataset['layout'] = this.now().id;
    });
    const follow = () => this.now.set(this.choose(this.now()));
    this.window.addEventListener('resize', follow);
    inject(DestroyRef).onDestroy(() =>
      this.window.removeEventListener('resize', follow)
    );
  }

  private choose(current?: ReturnType<typeof layoutFor>) {
    const { innerWidth, innerHeight } = this.window;
    return layoutFor(innerWidth, innerHeight, current);
  }
}
