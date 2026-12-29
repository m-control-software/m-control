# Proposal

## Why

Python tools need Python 3.11 or newer. On an older one they crash while they load, and `mctl run` says "This looks
like a bug. Please report it.", although the user can fix it. `mctl doctor`, which should have said so before, reports
that Python as fine.

## What Changes

- `mctl doctor` shows the version of the Python that starts the tools. One that is too old is a failure that says what
  to do. A version that cannot be read is a warning.
- When a Python tool crashes and its Python is too old, the `error` that `mctl` adds names that version, the oldest one
  that works and what to do, and has `recoverable` true. The code `TOOL_CRASH` and the exit code 2 stay.
- `mctl` looks at the version only after such a crash, so no run that works gets slower.

Not part of this change:

- A field in the manifest for the version that a tool needs. There is one oldest Python for all tools, and ADR-0010 says
  why the manifest has no `requires`.
- The same for the other runtimes. Node tools run with the Node.js of `mctl`, which the installer has checked.
- A tool that works on an older Python, or that reports its own `error` there and exits with 1. `mctl` adds nothing then.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tool-protocol`: the oldest Python that a tool can count on, and what the `error` after a crash says on an older one.
- `cli`: `doctor` checks the version of Python.

## Impact

- `packages/core`: the runner, and the one place that knows the oldest Python.
- `apps/mctl`: `doctor`.
- No new version of the manifest or the config, and no new error code. A script that reads `recoverable` of a
  `TOOL_CRASH` can now see true. `mctl doctor` exits with 1 where it exited with 0 when Python is older than 3.11.
