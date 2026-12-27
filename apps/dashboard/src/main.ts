import { provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { DemoHub, demoOptions, exposeHub } from '@m-control/contracts';
import { App, HUB, OPTIONS } from './app';

declare const PHONE: boolean;

const options = demoOptions(location.search, PHONE);
const hub = new DemoHub(options.size);
exposeHub(hub);
bootstrapApplication(App, {
  providers: [
    provideZonelessChangeDetection(),
    { provide: HUB, useValue: hub },
    { provide: OPTIONS, useValue: options },
  ],
}).catch((err) => console.error(err));
