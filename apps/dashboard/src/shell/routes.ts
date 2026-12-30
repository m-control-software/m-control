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
  { path: '**', component: NoSuchPlace },
];
