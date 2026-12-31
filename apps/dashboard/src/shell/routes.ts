import type { Routes } from '@angular/router';
import { Board } from './board';
import { NoSuchPlace } from './no-such-place';
import { Settings } from './settings';

export const ROUTES: Routes = [
  { path: '', pathMatch: 'full', component: Board },
  {
    path: 'settings',
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'appearance' },
      { path: 'appearance', component: Settings },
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
