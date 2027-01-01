import { z } from 'zod';

/**
 * zod tries `new Function` once, when the first schema of an object is made. The content policy
 * of the page refuses that, and the browser writes an error. So this has to run before anything
 * imports the contracts, which make theirs when they are loaded: see main.ts.
 */
z.config({ jitless: true });
