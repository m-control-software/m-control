/**
 * The icons, drawn for this design: the inside of an SVG with the viewBox
 * `0 0 24 24`, `fill="none"`, `stroke="currentColor"` and round line ends.
 */

export type IconId =
  | 'starting'
  | 'working'
  | 'permission'
  | 'input'
  | 'idle'
  | 'done'
  | 'failed'
  | 'stale'
  | 'ended'
  | 'unknown'
  | 'settings'
  | 'down';

export const ICON_STROKE = 2.2;
/** The very large icon of a takeover has thinner lines. */
export const ICON_STROKE_LARGE = 1.7;

export const ICONS: Record<IconId, string> = {
  starting: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3.2 3.5"/>',
  working:
    '<path d="M20.5 12A8.5 8.5 0 1 1 12 3.5"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>',
  permission:
    '<rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9M12 14.4v2.4"/>',
  input:
    '<path d="M3.5 4.5h17v12h-9l-4.6 4v-4H3.5z"/><path d="M9.9 8.3a2.1 2.1 0 1 1 3.1 1.9c-.7.35-1 .7-1 1M12 13.6v.05" stroke-width="1.8"/>',
  idle: '<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12h7.4"/>',
  done: '<path d="M4 12.8l5.2 5.2L20 7" stroke-width="3"/>',
  failed:
    '<path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z"/><path d="M9 9l6 6M15 9l-6 6"/>',
  stale:
    '<path d="M4 19.5v-3M9.3 19.5v-6.5M14.6 19.5V9M20 19.5V4.5"/><path d="M3 5l16 16"/>',
  ended: '<rect x="5.5" y="5.5" width="13" height="13" rx="1.5"/>',
  unknown:
    '<circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/><path d="M7 17L17 7"/>',
  settings:
    '<path d="M3.5 7h9M18.5 7h2M3.5 17h2M11.5 17h9"/><circle cx="15.5" cy="7" r="2.8"/><circle cx="8.5" cy="17" r="2.8"/>',
  down: '<path d="M12 4v15M5.5 12.5L12 19l6.5-6.5"/>',
};
