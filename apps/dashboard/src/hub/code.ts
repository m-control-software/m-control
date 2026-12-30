/**
 * The one-time code of `mctl hub open` is after `#`, the part of an address that a browser sends to
 * nobody. The places of the page are there too. This takes the code out of the address bar at once.
 */
const BEFORE_IT = '#code=';

/**
 * main.ts calls it before anything else runs.
 *
 * @param place what the address has after it, from `#` on
 */
export function takeCode(
  { location, history }: Pick<Window, 'location' | 'history'>,
  place = ''
): string | null {
  const { hash, pathname, search } = location;
  if (!hash.startsWith(BEFORE_IT)) return null;
  history.replaceState(null, '', pathname + search + place);
  // As it is: the hub makes a code of letters that need no encoding, and says no to any other.
  return hash.slice(BEFORE_IT.length) || null;
}

/**
 * For a code that comes into a page that is open already.
 *
 * It has to be registered before the application starts, and for `popstate`. The router listens to
 * that too, and reads the address when it hears it: a listener that is called after it, or one for
 * `hashchange`, is too late. The router has written the code back into the address by then.
 *
 * @param placeNow where the page is. The address does not say it any more
 * @returns what ends it
 */
export function onLaterCode(
  window: Window,
  placeNow: () => string,
  take: (code: string) => void
): () => void {
  const listen = () => {
    const code = takeCode(window, placeNow());
    if (code !== null) take(code);
  };
  // Capture: before every listener that has not asked for it, whoever was first.
  window.addEventListener('popstate', listen, { capture: true });
  return () => window.removeEventListener('popstate', listen, true);
}
