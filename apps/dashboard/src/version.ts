import { InjectionToken } from '@angular/core';

/** main.ts gives the real one, and a test its own. */
export const VERSION = new InjectionToken<string>('the version of the hub');

/**
 * The version of the hub that served this page. The hub writes it into index.html when it reads
 * that file. Behind a dev server nobody does, and the text for its place is still there.
 */
export function versionOf(page: Document): string {
  const version = page
    .querySelector('meta[name="m-control-version"]')
    ?.getAttribute('content');
  return version && !version.includes('%') ? `v${version}` : 'dev server';
}
