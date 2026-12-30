import type { z } from 'zod';

/** A browser whose storage is turned off, or full, throws. For the page that is one without any. */
export function attempt<T>(act: () => T): T | undefined {
  try {
    return act();
  } catch {
    return undefined;
  }
}

/** What is under this key. null: nothing, or nothing that this page can read. */
export function readJson<T extends z.ZodType>(
  storage: () => Storage,
  key: string,
  shape: T
): z.infer<T> | null {
  // Not even the message of an error is passed on: it quotes the text.
  return (
    attempt(
      () =>
        shape.safeParse(JSON.parse(storage().getItem(key) ?? 'null')).data ??
        null
    ) ?? null
  );
}
