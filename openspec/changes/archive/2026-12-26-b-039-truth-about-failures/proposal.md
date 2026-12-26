# Proposal

## Why

Several failures of `mctl` and its tools say something that is not true, lose a result or damage a setting:
a broken answer of a service looks like "nothing waiting", one bad event ends a run and its result is lost,
`mctl doctor` reports keys as missing that it never looked at, and the Windows installer rewrites the user's
PATH. A message that cannot be trusted is worse than none, because the user acts on it.

## What Changes

- `agent-status` reports a source whose answer does not have the promised form as failed. An odd name or
  title of one entry costs only that name. `maxAgeHours` has to be a number above 0.
- After a config error, `mctl doctor` and `mctl list` say what they left out, and `doctor` reports no key as
  missing, and no runtime as a failure whose command the config may name.
- A tools root that is a file is skipped with a warning; the other roots still count.
- A `started`, `log` or `error` event whose payload is not an object is skipped with a warning, and the run
  goes on.
- A tool does not end before its output has been taken. `hello-world` and `agent-status` could cut off a
  large result.
- No tool quotes a request that it cannot read. `hello-world`, `yt-download`, `chrome-bridge` and both
  templates did.
- `install.ps1` leaves what is in the user's PATH as it is stored, and adds its entry.
- `hello-python` and the Python template read the request as UTF-8, whatever the code page of Windows is.
- `setup=claude-hooks` of `agent-status` tells settings that it cannot read from settings that are not JSON.

Not part of this change: anything that B-039 dropped, and the other options of `agent-status`.

## Capabilities

### New Capabilities

- `agent-status`: when a source counts as failed, the time window, and the messages of the setup. Only what
  this change touches.

### Modified Capabilities

- `tool-protocol`: an event with a payload of the wrong kind, a request that is not valid JSON, and output
  that is read slowly.
- `tool-discovery`: a tools root that is not a directory.
- `cli`: `list` and `doctor` after a config error, and a tools root that is not a directory.
- `installation`: what the installer does to the PATH on Windows.

## Impact

- `packages/core`: runner and discovery. The error classes `NotImplementedError` and `DiscoveryError` go,
  because nothing throws them any more. Nothing in this repository catches them.
- `apps/mctl`: `list`, `run` and `doctor`.
- Tools `agent-status`, `hello-world`, `hello-python`, `yt-download` and `chrome-bridge`, and both templates.
- `scripts/install.ps1`. Its switch `-SkipPath`, which was for its test only, is replaced.
- No new version of the manifest or the config. A tool that follows the protocol is not affected. A script
  that passed an unusable `maxAgeHours` to `agent-status` now gets an error instead of a guess.
