# Proposal

## Why

Three things that the verifiers of B-203 and B-208 found:

- One file that hangs makes every session of its config folder "No reading", and keeps the hub from ending: Node waits at
  its end for every read of a file. `mctl hub stop` ends such a hub by force after 10 seconds, where a stop has five.
- After every change of a status without a write to the log, a newer log is looked for through all folders for five
  seconds. Nothing bounds how often.
- A hub that was started with `CLAUDE_CONFIG_DIR` naming a folder that the list in the config does not name shows nothing
  of that folder, and only `mctl doctor` says so.

## What Changes

- The reading waits at most a second for one file. The session of a file that hangs gets old, and the others are read.
  When two files hang, nothing more is opened until one answers, because Node has four threads for the whole hub.
- The hub ends within five seconds, also while a file hangs.
- A newer log is looked for at most 12 times a minute for each session. A dialog that has just opened is always looked for.
- `mctl hub start` and `mctl hub status` say that the folder of `CLAUDE_CONFIG_DIR` is not read, without its path.

Not part of this change:

- A folder whose listing hangs. All of its sessions get old, as before, and the other folders go on.
- A line on the page about `CLAUDE_CONFIG_DIR`. It needs a new kind of notice, so a new version of the contract.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `claude-sessions`: a file that hangs, and the limit for the search of a newer log.
- `hub`: a clean stop while a file hangs.
- `cli`: what `hub start` and `hub status` say.

## Impact

- `packages/agents`, `apps/hub` and `apps/mctl`. The status of the hub on the local channel gets one field more.
- No change of the contract, the config or the store.
