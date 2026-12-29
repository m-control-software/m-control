/** What Windows says while a scanner, an indexer or an editor has the file. It passes. */
const HELD = ['EPERM', 'EACCES', 'EBUSY'];
/** Together less than the time that a stop gives to a request. */
export const WAITS_MS = [10, 20, 50, 100, 200, 400, 800];

export const codeOf = (err: unknown): string =>
  String((err as NodeJS.ErrnoException | undefined)?.code);

/** Does something with a file, and tries it again while another program has that file. */
export async function whenFree<T>(
  act: () => Promise<T>,
  waitsMs = WAITS_MS
): Promise<T> {
  for (const wait of waitsMs) {
    try {
      return await act();
    } catch (err) {
      if (!HELD.includes(codeOf(err))) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
  return act();
}
