import type { Routes } from '@angular/router';
import { Board } from './board';
import { NoSuchPlace } from './no-such-place';
import { AboutPage } from './settings/about-page';
import { AlertsPage } from './settings/alerts-page';
import { AppearancePage } from './settings/appearance-page';
import { KeyboardPage } from './settings/keyboard-page';
import { Settings } from './settings/settings';

export const ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: Board },
  {
    path: 'settings',
    component: Settings,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'alerts' },
      { path: 'alerts', component: AlertsPage },
      { path: 'appearance', component: AppearancePage },
      { path: 'keyboard', component: KeyboardPage },
      { path: 'about', component: AboutPage },
    ],
  },
  // To look at every tile and lane in every state. Nothing leads there, and it is loaded only then.
  {
    path: 'kitchen-sink',
    loadComponent: () =>
      import('../kitchen-sink/kitchen-sink').then((one) => one.KitchenSink),
  },
  { path: '**', component: NoSuchPlace },
];
