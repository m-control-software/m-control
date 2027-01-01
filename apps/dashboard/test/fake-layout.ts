import { vi } from 'vitest';

/**
 * As much of a layout as the board asks for. jsdom has none: every size is 0 there, and nobody tells when
 * one changes. A letter is `letter` wide, a place for a text is as wide as the test says, and a unit is 1.
 */
export function fakeLayout() {
  const sizes = {
    /** The board, in units. */
    board: [272.5, 98] as [number, number],
    /** The room for the waits in the lane. A row is 12 high, and the line that counts the rest 6. */
    waits: 1000,
    /** The scroll bar, when the board scrolls. */
    bar: 0,
    letter: 1,
    /** Of every place for a text that has no other width in `rooms`. */
    room: 1000,
    /** By a selector. */
    rooms: {} as Record<string, number>,
  };
  const all = new Set<FakeObserver>();

  class FakeObserver {
    readonly targets = new Set<Element>();
    constructor(private readonly tell: ResizeObserverCallback) {
      all.add(this);
    }
    observe(target: Element) {
      this.targets.add(target);
    }
    unobserve(target: Element) {
      this.targets.delete(target);
    }
    disconnect() {
      this.targets.clear();
    }
    changed(selector: string) {
      const entries = [...this.targets]
        .filter((target) => target.matches(selector))
        .map((target) => ({ target }) as unknown as ResizeObserverEntry);
      if (entries.length > 0) this.tell(entries, this);
    }
  }
  vi.stubGlobal('ResizeObserver', FakeObserver);

  const widthOf = (element: Element) => {
    if (element.matches('.ruler')) return 40;
    if (element.matches('.ruler-letters')) return 20 * sizes.letter;
    const own = Object.entries(sizes.rooms).find(([one]) =>
      element.matches(one)
    );
    return own?.[1] ?? sizes.room;
  };
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      if (this.matches('mc-tiles')) return new DOMRect(0, 0, ...sizes.board);
      const height = this.matches('mc-wait-list')
        ? sizes.waits
        : this.matches('.waits-ruler')
          ? this.matches('.is-more')
            ? 6
            : 12
          : 10;
      return new DOMRect(0, 0, widthOf(this), height);
    }
  );
  // jsdom has no such method at all.
  Range.prototype.getBoundingClientRect = function () {
    const letters = [...new Intl.Segmenter().segment(this.toString())];
    return new DOMRect(0, 0, letters.length * sizes.letter, 10);
  };
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
    function (this: HTMLElement) {
      return this.matches('.is-scrolling') ? sizes.bar : 0;
    }
  );
  return {
    sizes,
    /** The browser tells that everything has another size, or only what the selector says. */
    resized: (selector = '*') => all.forEach((one) => one.changed(selector)),
  };
}
