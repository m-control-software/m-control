// Writes packages/tokens/dist/tokens.css from the data in packages/tokens/src. The
// build of that package runs it, after tsc.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tokensCss } from '@m-control/tokens';

const target = fileURLToPath(
  new URL('../packages/tokens/dist/tokens.css', import.meta.url)
);
writeFileSync(target, tokensCss());
