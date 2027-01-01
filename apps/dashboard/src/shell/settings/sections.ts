import { ABOUT, ALERTS, APPEARANCE, KEYBOARD } from '../places';

/**
 * The sections of the settings, in their order. "Settings" opens the first one, `SETTINGS` in places.ts. A new one is one more line here, and its route in routes.ts.
 * None is here before it works.
 */
export const SECTIONS = [
  { name: 'Alerts', at: ALERTS },
  { name: 'Appearance', at: APPEARANCE },
  { name: 'Keyboard', at: KEYBOARD },
  { name: 'About', at: ABOUT },
];
