# Proposal

## Why

The hub can show sessions, and so far only made-up ones. The one real reader, in the tool `agent-status`, makes a
status straight from a file: it cannot hold two open requests, forgets everything between two runs, and one source that
hangs once stopped all of them (B-023). Before the first real reader moves into the hub (B-109), the rules have to be
in one place: which facts there are, how the shown status follows from them, who a session is, and what happens when a
source fails. That place is `packages/agents`.

## What Changes

- **A new package, `packages/agents`,** with the model of a session and no reader of any agent yet.
- **Facts are kept apart:** the process, the turn, the set of open requests, a result that nobody read, and the age of
  the last good reading. One table makes the status from them.
- **A session is its process:** PID and start time. Clients get an id that is the same after a restart of the hub,
  without anything stored.
- **Sources run apart,** each with its own time limit. A failed read keeps what was shown and marks it old.
- **The contract gets one field,** `openRequests`, for "2 requests are open". Version 8.
- **A second run of the mutation tests,** for this package.

## What a user notices

Nothing yet: no real session reaches a screen before B-109. What this change fixes is how every later tile behaves.

1. A wait is never hidden by another fact, and two open requests are counted as two.
2. A session whose process was killed, or whose PID now belongs to another program, is "Ended", whatever its file says.
3. What a source cannot tell is "Status unknown" or says "Probably", never a status that looks certain.
4. A source that hangs, breaks or answers late leaves the other sources alone. Its sessions keep their last status with
   the age of the reading, and then say "No reading".
5. After a start of the hub, no old result is "Done, not read".

## Questions for the owner

Three, in [design.md](design.md#the-questions-for-the-owner), with options, cost and advice: when "Done, not read"
ends by itself; what a wait with an unknown reason shows; whether a helper of an agent gets a tile. None of them
changes more than one row of the table, so the package can be built before the answers.

## Where the item is wrong, too large or too early

- **"Six situations are tested for every agent" cannot be done as written.** Only Claude has evidence, and no reader is
  in the package. Proposed: "six situations and two open requests are tested on the model, for every kind of source;
  each item that brings a reader runs the same table on its recording" (design, decision 9).
- **"This item starts `packages/agents`" in B-109** becomes "adds the reader". The line between the two is decision 1,
  and the order is B-201 first.
- **Not too large, with two things left out:** the message that tells a page that a source has failed, which the
  contract does not have (decision 6; proposed as a small item after B-109), and how a hook and a registry fit
  together (B-202).
- **The field of the contract can be cut off** as an item of its own, if B-111 or B-125 should merge first: it is
  group 6 of the tasks and shares no file with the rest.

## Not part of this change

| What | Item |
|---|---|
| The reader of Claude's registry, and the hub that runs it | B-109 |
| Watching, the rescan, start times on Linux, profiles, recordings | B-203, B-208 |
| Hooks, and an event next to a state | B-202 |
| The other agents | B-204 to B-207 |
| A topic of the stream for the state of each source | proposed as a new item |
| An action that marks a result as read; the list of requests with their ids | B-211, B-209, B-214 |
| The attention items and the alerts | B-209, B-210 |

## Capabilities

### New Capabilities

- `agent-sessions`: what m-control concludes about a session of an agent from what its sources say: the status, how far
  it can be trusted, who the session is, and what a failed source does to it.

### Modified Capabilities

- `hub-api`: a session says how many requests are open in it.

## Impact

- New: `packages/agents` (a workspace), a second Stryker config, `packages/agents/**` in `mutation.yml`.
- Changed: `pnpm build` and `typecheck` (one more package before the hub and `mctl`), the aliases in
  `vitest.config.mts` and `tsconfig.json`, `packages/contracts` (version 8), the made-up sessions of the hub.
- No new dependency. No stored data. No route. Nothing for Windows alone: all of it is checked by unit tests on both
  systems in CI.
