export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;

/** For as long as the hub runs. It does not keep the process alive. */
export function every(ms: number, act: () => void): void {
  setInterval(act, ms).unref();
}

/** Once at the start of the hub, and once an hour. */
export function cleanEveryHour(clean: (now: Date) => void): void {
  clean(new Date());
  every(HOUR_MS, () => clean(new Date()));
}
