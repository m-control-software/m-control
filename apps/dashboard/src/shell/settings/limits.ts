import type { WaitLimits } from '../../tile/words';

/**
 * Which limits can be chosen, in minutes. The hub takes every whole minute from 1 to 1440, so another
 * choice is a change of this table and of nothing else.
 */
export const STEP = 5;
const LOWEST = 5;
const HIGHEST = 120;

export type LimitName = keyof WaitLimits;

/**
 * The value that a press on "less" (-1) or "more" (1) leads to: the next step, also from a value that
 * is on none. null: there is none, because it is at its end or at the other limit.
 */
export function nextLimit(
  limits: WaitLimits,
  name: LimitName,
  direction: -1 | 1
): number | null {
  const now = limits[name];
  const step =
    direction < 0
      ? Math.min(Math.ceil(now / STEP) * STEP - STEP, HIGHEST)
      : Math.max(Math.floor(now / STEP) * STEP + STEP, LOWEST);
  const next = { ...limits, [name]: step };
  return step >= LOWEST && step <= HIGHEST && next.alertMin < next.takeoverMin
    ? step
    : null;
}
