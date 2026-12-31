/**
 * "14:29": 24 hours in every language of the browser, for every time of day on the page. A new format
 * each time, because one keeps the time zone in which it was made, and a laptop travels.
 */
export const timeOfDay = (at: Date | number): string =>
  new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
