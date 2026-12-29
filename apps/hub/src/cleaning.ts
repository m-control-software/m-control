const HOUR_MS = 60 * 60 * 1000;

/** Once at the start of the hub, and once an hour. */
export function cleanEveryHour(clean: (now: Date) => void): void {
  clean(new Date());
  setInterval(() => clean(new Date()), HOUR_MS).unref();
}
