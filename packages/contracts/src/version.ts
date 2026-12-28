/**
 * The version of the whole contract. Raise it for every change of a shape that
 * reaches `main`, also for an added field: a client that was built with another
 * number loads itself again, and that is cheaper than one that is silently wrong.
 * `pnpm contracts` refuses a change without it.
 */
export const CONTRACT_VERSION = 1;
