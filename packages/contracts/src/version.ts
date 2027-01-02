/**
 * The version of the whole contract. Raise it for every change that reaches `main`:
 * of a shape, also for an added field, and of a route, a topic, the HTTP status of an
 * error or what counts as content. All of that is in the generated file. A client that was built with another
 * number loads itself again, and that is cheaper than one that is silently wrong.
 * `pnpm contracts` refuses a change without it.
 */
export const CONTRACT_VERSION = 10;
