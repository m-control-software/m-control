# Proposal

## Why

A tile with a finished answer says "Done, not read". The owner saw it with real sessions on 2027-01-01: he had read the
answer, and only not replied yet. The hub knows that a turn ended and that no prompt came after it. It does not know what
anybody has read.

## What Changes

- The tile says "Done", and a tile of a session that cannot be read any more says "Last seen: done".
- The spec names the status `done` where it had the old words.

Not part of this change:

- When a session is `done`, and when it is `idle`. Both stay as they are, and so does the look of the tile.
- A tap that says "I have read it". It can come with B-209.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `claude-sessions`: one requirement names the status instead of the old words. What it demands stays.

## Impact

- `packages/tokens`: the words of one status. Every screen takes them from there.
- No change of the contract, the config or the store.
