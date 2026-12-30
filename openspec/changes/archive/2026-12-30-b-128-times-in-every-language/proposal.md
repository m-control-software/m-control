# Proposal

## Why

The page names a time in two places and writes it in two ways. "Since 14:29", while the hub does not answer, has 24 hours
always. The clock of the shell follows the language of the browser, so in an English one it says "2:29 PM" next to it. The
approved design has 24 hours.

## What Changes

- The clock of the shell has 24 hours in every language of the browser, as "Since 14:29" has.
- Both come from the same code, and so does every later time of day on the page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dashboard`: how the page writes a time of day.

## Impact

- `apps/dashboard/src/time.ts` (new), `src/shell/clock.ts`, `src/hub/words.ts`, and the style of "PM", which goes.
- A browser in a language with 12 hours, or with digits of its own, shows another clock than before. Every other one, such
  as a Polish or a German one, looks as it did.
- Nothing changes on the hub or in the contract.
