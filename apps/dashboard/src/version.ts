import { DOCUMENT, InjectionToken, inject } from '@angular/core';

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

/**
 * True when the hub that served this page says that its sessions are made up. It writes `yes` or `no`
 * into index.html, so the page knows before it is signed in. Anything else, as behind a dev server, is
 * no. The first message of the stream says it too, and then that one counts: see Hub.isDemo.
 */
export const isDemoPage = (page: Document): boolean =>
  page.querySelector('meta[name="m-control-demo"]')?.getAttribute('content') ===
  'yes';

export const DEMO_PAGE = new InjectionToken<boolean>('isDemoPage()', {
  providedIn: 'root',
  factory: () => isDemoPage(inject(DOCUMENT)),
});
