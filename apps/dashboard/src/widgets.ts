import type { Type } from '@angular/core';

export type Widgets = Record<string, () => Promise<Type<unknown>>>;

export const WIDGETS: Widgets = {
  note: () => import('./widgets/note').then((m) => m.Note),
  tally: () => import('./widgets/tally').then((m) => m.Tally),
};
