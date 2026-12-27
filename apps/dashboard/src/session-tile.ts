import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  ElementRef,
  afterRenderEffect,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  type Session,
  age,
  fitMiddle,
  isNeed,
  waitPercent,
  word,
} from '@m-control/contracts';
import { Icon } from './art';

/** A name that is cut in the middle when it does not fit. */
@Directive({
  selector: '[mcMiddle]',
  host: { '(window:resize)': 'again()' },
})
export class Middle {
  readonly mcMiddle = input.required<string>();
  private readonly sizes = signal(0);

  constructor() {
    const el: HTMLElement = inject(ElementRef).nativeElement;
    afterRenderEffect(() => {
      this.sizes();
      fitMiddle(el, this.mcMiddle());
    });
    void document.fonts?.ready.then(() => this.again());
  }

  protected again(): void {
    this.sizes.update((n) => n + 1);
  }
}

@Component({
  selector: '.wait[mcMinutes]',
  template: '<i [style.width.%]="percent(mcMinutes())"></i>',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WaitBar {
  readonly mcMinutes = input.required<number | null>();
  protected readonly percent = waitPercent;
}

/** What is inside a tile. The board gives it its place and its behaviour. */
@Component({
  selector: '[mcSessionTile]',
  imports: [Icon, Middle, WaitBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let s = mcSessionTile();
    <div class="meta">
      <span class="clip">{{ s.agent }} · {{ s.at }}</span>
      <span class="num">read {{ s.read }} ago</span>
    </div>
    <div class="name clip"><span [mcMiddle]="s.repo"></span></div>
    <div class="title clip">{{ s.title }}</div>
    <div class="branch clip"><span [mcMiddle]="s.branch"></span></div>
    <div class="st">
      <svg [mcIcon]="s.status"></svg>
      <span class="clip">{{ word(s) }}</span>
    </div>
    <div class="subrow">
      <span class="sub clip">{{ s.sub }}</span>
      <span class="age num">{{ age(s.minutes) }}</span>
    </div>
    @if (isNeed(s)) {
      <div class="wait" [mcMinutes]="s.minutes"></div>
    }
  `,
})
export class SessionTile {
  readonly mcSessionTile = input.required<Session>();
  protected readonly word = word;
  protected readonly age = age;
  protected readonly isNeed = isNeed;
}
