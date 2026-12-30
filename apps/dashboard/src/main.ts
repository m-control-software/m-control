// Has to stay the first import: see there.
import './no-eval';
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App, VERSION, VISIT } from './app';
import { takeCode } from './hub/code';
import { CredentialStore } from './hub/credential';
import { signIn } from './hub/sign-in';
import { visit } from './hub/visit';
import { whoAmI } from './hub/who-am-i';
import { versionOf } from './version';

/**
 * After this, a hub that has said nothing does not answer. The page has to say so within five
 * seconds after it was loaded, and Angular needs a part of them.
 */
const LIMIT_MS = 4500;

// Before the application starts, so that nothing else sees it in the address.
const code = takeCode(window);

/** One limit for all that is asked, from the moment when the page was loaded. */
function visitHub() {
  const limit = AbortSignal.timeout(LIMIT_MS);
  return visit({
    code,
    store: new CredentialStore(window),
    whoAmI: (credential) => whoAmI(credential, limit, location.href),
    signIn: (one) => signIn(one, limit, location.href),
    now: () => new Date(),
  });
}

bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    { provide: VERSION, useValue: versionOf(document) },
    { provide: VISIT, useValue: visitHub },
  ],
}).catch((err: unknown) => console.error(err));
