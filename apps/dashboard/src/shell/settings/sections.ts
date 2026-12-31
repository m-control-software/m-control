import { ABOUT, KEYBOARD, SETTINGS } from '../places';

/**
 * The sections of the settings, in their order. A new one is one more line here, and its route in routes.ts.
 * None is here before it works.
 */
export const SECTIONS = [
  { name: 'Appearance', at: SETTINGS },
  { name: 'Keyboard', at: KEYBOARD },
  { name: 'About', at: ABOUT },
];
