import {
  DOCUMENT,
  DestroyRef,
  Directive,
  ElementRef,
  Injectable,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import type { Fitted } from './words';

/** The fewest letters of a name of which both ends still say something. */
const BOTH_ENDS = 7;
/** How much of what is left comes from the start. */
const START = 0.58;
const DOTS = '…';
/** A line without a text is as high as one with it. */
const EMPTY = '\u200b';

/** What somebody sees as one letter can be several signs, and half of one is another letter or none. */
const segmenter = new Intl.Segmenter();
export const lettersOf = (text: string) =>
  [...segmenter.segment(text)].map(({ segment }) => segment);

/** How wide the parts of a name are. */
export interface Widths {
  /** Its first `n` letters. */
  upTo(n: number): number;
  /** The rest of it, from letter `n` on. */
  from(n: number): number;
  dots: number;
  room: number;
}

/**
 * A name that does not fit, without its middle: both ends say something. Where only a few letters fit, it
 * is the start alone.
 */
export function shorten(letters: readonly string[], widths: Widths): string {
  const { upTo, from, dots, room } = widths;
  const parts = (n: number) =>
    n < BOTH_ENDS
      ? [n, letters.length]
      : [Math.ceil(n * START), letters.length - (n - Math.ceil(n * START))];
  const isRoomFor = (n: number) => {
    const [head, tail] = parts(n);
    return upTo(head) + dots + from(tail) <= room;
  };
  let most = 1;
  for (let over = letters.length; over - most > 1; ) {
    const n = (most + over) >> 1;
    if (isRoomFor(n)) most = n;
    else over = n;
  }
  const [head, tail] = parts(most);
  return `${letters.slice(0, head).join('').trimEnd()}${DOTS}${letters.slice(tail).join('').trimStart()}`;
}

/** Less than this is not seen, and a width is never exact. */
const HAIR = 0.1;

/**
 * Fits the texts of a board into their places. Each place is as wide as what is next to it leaves, whatever
 * is written in it, so its width can be watched: it changes with the window, the font and the time beside it.
 *
 * All of them are measured together, in one layout. Nothing else writes into these elements.
 */
@Injectable()
export class Fitter {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly texts = new Map<Element, string | Fitted>();
  private readonly asked = new Set<Element>();
  private readonly watch = new ResizeObserver((entries) =>
    this.fit(entries.map(({ target }) => target))
  );

  constructor() {
    // The letters that Barlow has in another file come later than the rest.
    const { fonts } = this.document;
    const again = () => this.fitAll();
    fonts?.addEventListener('loadingdone', again);
    inject(DestroyRef).onDestroy(() => {
      this.watch.disconnect();
      fonts?.removeEventListener('loadingdone', again);
    });
  }

  /** From now on this text is in this element, as much of it as fits. */
  put(element: Element, text: string | Fitted): void {
    if (!this.texts.has(element)) this.watch.observe(element);
    this.texts.set(element, text);
    if (this.asked.size === 0)
      afterNextRender(
        () => {
          const asked = [...this.asked];
          this.asked.clear();
          this.fit(asked);
        },
        { injector: this.injector }
      );
    this.asked.add(element);
  }

  remove(element: Element): void {
    this.watch.unobserve(element);
    this.texts.delete(element);
    this.asked.delete(element);
  }

  /** For what no width tells: another font. */
  fitAll(): void {
    this.fit([...this.texts.keys()]);
  }

  private fit(elements: readonly Element[]): void {
    const all = elements.flatMap((element) => {
      const text = this.texts.get(element);
      return text === undefined ? [] : [{ element, text }];
    });
    // First everything is written, then everything is read, and then the few that do not fit are
    // written again. The dots are there only to be measured.
    for (const { element, text } of all)
      element.textContent = `${wholeOf(text) || EMPTY}${DOTS}`;
    const done = all.map(({ element, text }) => fitted(element, text));
    for (const [i, { element, text }] of all.entries()) {
      const shown = done[i];
      element.textContent = shown || EMPTY;
      const whole = wholeOf(text);
      // `scrollWidth` does not see it any more, so the element says that its name is cut.
      if (typeof text === 'string' && shown !== whole)
        element.setAttribute('data-full', whole);
      else element.removeAttribute('data-full');
    }
  }
}

const wholeOf = (text: string | Fitted) =>
  typeof text === 'string' ? text : text.long;

const isSame = (a: string | Fitted, b: string | Fitted) =>
  typeof a === 'string' || typeof b === 'string'
    ? a === b
    : a.long === b.long && a.short === b.short;

/** What has room in the element, which has the whole text and the dots after it now. */
function fitted(element: Element, text: string | Fitted): string {
  const whole = wholeOf(text);
  const node = element.firstChild!;
  const range = element.ownerDocument.createRange();
  const width = (start: number, end: number) => {
    range.setStart(node, start);
    range.setEnd(node, end);
    return range.getBoundingClientRect().width;
  };
  const room = element.getBoundingClientRect().width + HAIR;
  const isFitting = whole === '' || width(0, whole.length) <= room;
  // Without a size it is not shown, and nobody knows what fits.
  if (isFitting || room <= HAIR) return whole;
  if (typeof text !== 'string') return text.short;
  const letters = lettersOf(whole);
  const starts = [0];
  for (const letter of letters) starts.push(starts.at(-1)! + letter.length);
  return shorten(letters, {
    upTo: (n) => width(0, starts[n]),
    from: (n) => width(starts[n], whole.length),
    dots: width(whole.length, whole.length + DOTS.length),
    room,
  });
}

/**
 * A text that has to fit. A name loses its middle, and a text of the page gets its short form. The element
 * has to be as wide as its room, not as its text.
 */
@Directive({ selector: '[mcFit]' })
export class Fit {
  readonly mcFit = input.required<string | Fitted>();
  /** What else its width hangs on, such as a status with thinner letters. */
  readonly mcFitWith = input<unknown>();

  constructor() {
    const fitter = inject(Fitter);
    const element = inject<ElementRef<Element>>(ElementRef).nativeElement;
    // The same words in another object are no news.
    const text = computed(this.mcFit, { equal: isSame });
    effect(() => {
      this.mcFitWith();
      fitter.put(element, text());
    });
    inject(DestroyRef).onDestroy(() => fitter.remove(element));
  }
}
