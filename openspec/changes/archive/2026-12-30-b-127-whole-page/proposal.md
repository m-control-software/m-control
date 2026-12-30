# Proposal

## Why

The trial of a version (`--check`) looks only at the files that `index.html` names. A version without its fonts, its
folder `brand/` or the icons that only the manifest names passes, and the installer switches to it. Without a page it
fails with a bare "ENOENT". And a hub reads and serves whatever is in the folder of its page: through a link also a file
from somewhere else on the machine, and a file below `page/api/` under `/api/`, where only routes are.

## What Changes

- The build writes a list of the files of the page and their digests next to the page. The trial compares the two: a
  file that is missing, changed or added fails it. The hub does not serve the list, and one that runs does not read it.
- Every fault of the page says what to do, in a checkout and in an install.
- A hub refuses a page that has a link in it or a file below `api/`, in the trial and when it starts. One that starts
  runs without a page then, as when the page is missing.
- The installer takes a version with a file too many in a bundle for damaged, and installs another copy. Otherwise the
  trial would refuse that version for ever, and "run the installer again" would not help.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub`: what the trial wants of the page, and which page a hub does not serve.
- `installation`: a file too many in the page is a damage that the installer repairs.

## Impact

- `scripts/copy-page.mjs`, `apps/hub/src/adapters/page.ts`, `check.ts` and `index.ts`, `scripts/install.mjs`.
- An installed version from before has no list. Only its own trial has ever looked at it, and a rollback tries nothing,
  so it goes on as before.
- No route, no shape of the contract and nothing that a client sees changes.
