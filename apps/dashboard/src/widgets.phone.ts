import type { Type } from '@angular/core';

/** The page for a phone is one file, so it has nothing to load later. */
export const WIDGETS: Record<string, () => Promise<Type<unknown>>> = {};
