# Proposal

## Why

The hub can show sessions, and so far only made-up ones. The one real reader, in the tool `agent-status`, makes a
status straight from a file: it cannot hold two open requests, forgets everything between two runs, and one source that
hangs once stopped all of them (B-023). Before the first real reader moves into the hub (B-109), the rules have to be
in one place: which facts there are, how the shown status follows from them, who a session is, when it has ended, and
what happens when a source fails. That place is `packages/agents`.

## What Changes

- **A new package, `packages/agents`,** with the model of a session and no reader of any agent yet.
- **Facts are kept apart:** the process, the turn, the set of open requests, a result that nobody read, and the age of
  the last good reading. One table makes the status from them.
- **A session is named by its process:** PID and start time, and the agent's own id where one process can hold several
  sessions. Clients get an id that is the same after a restart of the hub, without anything stored.
- **Only a process that is gone, or the word of its source, ends a session.**
- **Sources run apart,** each with its own time limit. A failed read keeps what was shown and marks it old.
- **A second run of the mutation tests,** for this package.
- **Nothing in the contract, the hub or the dashboard.**

## What a user notices

Nothing yet: no real session reaches a screen before B-109. What this change fixes is how every later tile behaves.

1. A wait is never hidden by another fact, and two open requests are counted as two.
2. A session whose process was killed, or whose PID now belongs to another program, is "Ended", whatever its file says.
   A session that is only missing for a moment is not.
3. What a source cannot tell is "Status unknown" or says "Probably", never a status that looks certain or calm.
4. A source that hangs, breaks or answers late leaves the other sources alone, and one file that cannot be read leaves
   the other sessions alone. What was shown stays, with the age of the reading, and then says "No reading".
5. After a start of the hub, no old result is "Done, not read", and files of sessions that are long gone give no tiles.

## What the owner decided

On 2026-12-31, as advised: "Done, not read" appears only when a source says that the agent finished. The reasons and the
other options are in [design.md](design.md#what-the-owner-decided).
Two things were decided in the proposal and told there: a wait with an unknown reason is "Probably needs an answer", and a
helper of an agent gets no tile until a recording shows one.

## Where the item is wrong, too large or too early

- **"Six situations are tested for every agent" cannot be done as written.** Only Claude has evidence, and no reader is
  in the package. Proposed: "six situations and two open requests are tested on the model, for every kind of source;
  each item that brings a reader runs the same table on its recording" (design, decision 9). The owner accepted it.
- **"This item starts `packages/agents`" in B-109** becomes "adds the reader". The line between the two is decision 1,
  and the order is B-201 first.
- **Cut after the attack of a second model:** the field `openRequests` of the contract (B-202 is the first item that
  needs it), the rule for two sources about one session (B-202), and a function that marks a result as read (B-211).
- **A new item is needed:** the stream cannot tell a page that a source has failed, or that none is set up. Proposed
  name: "The stream tells the state of every source", after B-109 and before B-209 (decision 6).

## Not part of this change

| What | Item |
|---|---|
| The reader of Claude's registry, and the hub that runs it | B-109 |
| Watching, the rescan, start times on Linux, profiles, recordings, the end of a log | B-203, B-208 |
| Hooks; an event next to a state; two sources about one session; the number of open requests in the contract | B-202 |
| The other agents | B-204 to B-207 |
| A topic of the stream for the state of each source | a new item |
| Marking a result as read from the dashboard; the list of requests with their ids | B-211, B-209, B-214 |
| The attention items and the alerts | B-209, B-210 |

## Capabilities

### New Capabilities

- `agent-sessions`: what m-control concludes about a session of an agent from what its source says: the status, how far
  it can be trusted, who the session is, when it has ended, and what a failed source does to it.

### Modified Capabilities

None.

## Impact

- New: `packages/agents` (a workspace), a second Stryker config, `packages/agents/**` in `mutation.yml`.
- Changed: `pnpm build` and `typecheck` (one more package before the hub and `mctl`), the aliases in
  `vitest.config.mts` and `tsconfig.json`, `scripts/mutation.mjs` and its test.
- No new dependency. No stored data. No route. No version of the contract. Nothing for Windows alone: all of it is
  checked by unit tests on both systems in CI.
