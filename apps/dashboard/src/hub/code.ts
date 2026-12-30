/**
 * The one-time code of `mctl hub open` is after `#`, the part of an address that a browser sends to
 * nobody. This takes it out of the address bar at once: main.ts calls it before anything else runs.
 */
const BEFORE_IT = '#code=';

export function takeCode({
  location,
  history,
}: Pick<Window, 'location' | 'history'>): string | null {
  const { hash, pathname, search } = location;
  if (!hash.startsWith(BEFORE_IT)) return null;
  history.replaceState(null, '', pathname + search);
  // As it is: the hub makes a code of letters that need no encoding, and says no to any other.
  return hash.slice(BEFORE_IT.length) || null;
}
