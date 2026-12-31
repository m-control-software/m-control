# Proposal

## Why

The implementers and verifiers of B-128 and B-129 left a few small gaps: a command that deletes a file of a hub which it
says it left alone, a removal that can end a stream of the command line, messages that are not true, and a promise of the
page that it does not keep in every case. The owner has decided two of them on 2026-12-31: the promise is corrected and the
page stays as it is, and the tab of a demo gets the name of its app.

## What Changes

- **`mctl hub stop --demo` and `start --demo` change nothing in the folder of a hub that is no demo,** and neither do the same
  commands without `--demo` in the folder of a demo. Before, they deleted its `open.html` first and looked then.
- **A removal never ends a stream of the command line,** also when somebody gave a browser its id in `devices.json`.
- **How to reach a demo** when `M_CONTROL_STATE_DIR` names its folder: with the variable as it was when that demo was started.
  "The folder above" is another one when the variable names a link.
- **`mctl doctor` says when the command of a runtime did not answer in time,** in the place of "not found on PATH". It is a
  warning: the command is there, and a slow first start is no fault of the setup. But it is never shown as good.
- **A tab that is shown again** says within three seconds that the hub does not answer, and within one second when what
  it has is older than seven. The page does this already; the spec promised one second in every case.
- **The tab of a demo is titled "m-control demo",** as its app.

**Not part of this change:** the time that `mctl doctor` waits, which stays at 10 seconds, and what the page does.

## Capabilities

### Modified Capabilities

- `cli`: what a refused command leaves alone, how to reach a demo, and a runtime that does not answer.
- `hub`: which streams a removal ends.
- `hub-api`: the title of the page of a demo.
- `dashboard`: how soon a page that is shown again says that the hub does not answer.

## Impact

- **Contracts, store, dependencies:** none.
- **Scripts:** `mctl doctor` exits with 0 where a runtime was only too slow, and with 1 as before where its command does not
  exist.
- **The page behind a dev server** is titled "m-control" also for a demo, because the hub writes the title. The label DEMO and
  the frame are there as before.
