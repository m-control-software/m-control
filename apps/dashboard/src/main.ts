// Has to stay the first import: see there.
import './no-eval';
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Router, withHashLocation } from '@angular/router';
import { App } from './app';
import { CODE } from './hub/browser';
import { onLaterCode, takeCode } from './hub/code';
import { Hub } from './hub/hub';
import { ROUTES } from './shell/routes';
import { VERSION, versionOf } from './version';

// Both before the application starts, so that nothing else sees a code in the address.
let code = takeCode(window);
const loadedAt = location.hash;
let router: Router | undefined;
let hub: Hub | undefined;
onLaterCode(
  window,
  () => (router?.navigated ? `#${router.url}` : loadedAt),
  (later) => (hub ? hub.offerCode(later) : (code = later))
);

bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(ROUTES, withHashLocation()),
    { provide: VERSION, useValue: versionOf(document) },
    { provide: CODE, useFactory: () => code },
  ],
})
  .then(({ injector }) => {
    router = injector.get(Router);
    hub = injector.get(Hub);
  })
  .catch((err: unknown) => console.error(err));
