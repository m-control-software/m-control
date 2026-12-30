// Has to stay the first import: see there.
import './no-eval';
import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { App, VERSION } from './app';
import { CODE } from './hub/browser';
import { takeCode } from './hub/code';
import { versionOf } from './version';

// Before the application starts, so that nothing else sees it in the address.
const code = takeCode(window);

bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    { provide: VERSION, useValue: versionOf(document) },
    { provide: CODE, useValue: code },
  ],
}).catch((err: unknown) => console.error(err));
