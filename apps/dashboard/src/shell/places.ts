/** The addresses of the places, after `#`. The routes are in routes.ts. */
export const BOARD = '/';
export const SETTINGS = '/settings/appearance';

export const isSettings = (place: string) =>
  /^\/settings(?![^/?#])/.test(place);
