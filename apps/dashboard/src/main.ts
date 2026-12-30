// Has to stay the first import: see there.
import './no-eval';
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, Router, withHashLocation } from '@angular/router';
import { App } from './app';
import { onLaterCode, takeCode } from './hub/code';
import { CredentialStore } from './hub/credential';
import { signIn } from './hub/sign-in';
import { visit } from './hub/visit';
import { Visits } from './hub/visits';
import { whoAmI } from './hub/who-am-i';
import { ROUTES } from './shell/routes';
import { VERSION, versionOf } from './version';

/**
 * After this, a hub that has said nothing does not answer. The page has to say so within five
 * seconds after it was loaded, and Angular needs a part of them.
 */
const LIMIT_MS = 4500;

/** One limit for all that a visit asks. */
const visits = new Visits((code) => {
  const limit = AbortSignal.timeout(LIMIT_MS);
  return visit({
    code,
    store: new CredentialStore(window),
    whoAmI: (credential) => whoAmI(credential, limit, location.href),
    signIn: (one) => signIn(one, limit, location.href),
    now: () => new Date(),
  });
});

// Both before the application starts, so that nothing else sees a code in the address.
void visits.start(takeCode(window));
const loadedAt = location.hash;
let router: Router | undefined;
onLaterCode(
  window,
  () => (router?.navigated ? `#${router.url}` : loadedAt),
  (code) => void visits.start(code)
);

bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    provideRouter(ROUTES, withHashLocation()),
    { provide: VERSION, useValue: versionOf(document) },
    { provide: Visits, useValue: visits },
  ],
})
  .then(({ injector }) => (router = injector.get(Router)))
  .catch((err: unknown) => console.error(err));
