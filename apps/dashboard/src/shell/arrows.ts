/** Where something is on the screen, as `getBoundingClientRect` says it. */
export type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

const DIRECTIONS: Record<string, readonly [x: number, y: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
export const isArrow = (key: string) => key in DIRECTIONS;

const middle = ({ left, top, width, height }: Box) => [
  left + width / 2,
  top + height / 2,
];

/**
 * Which of `others` an arrow key leads to: the nearest one on that side, where a step to the side
 * counts more than one straight on. -1: there is none.
 */
export function nextTo(from: Box, others: Box[], key: string): number {
  const [dx, dy] = DIRECTIONS[key];
  const [x, y] = middle(from);
  let best = -1;
  let shortest = Infinity;
  for (const [i, other] of others.entries()) {
    const [a, b] = middle(other);
    const ahead = (a - x) * dx + (b - y) * dy;
    const aside = Math.abs((a - x) * dy) + Math.abs((b - y) * dx);
    const way = ahead + aside * 2.5;
    if (ahead > 2 && way < shortest) {
      shortest = way;
      best = i;
    }
  }
  return best;
}

/** Whether it can still scroll the way of this key. */
export function canScroll(part: Element, key: string): boolean {
  const { scrollTop, scrollHeight, clientHeight } = part;
  if (key === 'ArrowUp') return scrollTop > 0;
  // A scrolled part is never at an exact pixel.
  return key === 'ArrowDown' && scrollTop + clientHeight < scrollHeight - 1;
}
