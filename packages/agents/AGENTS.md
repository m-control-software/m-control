# packages/agents — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. It turns what can be read about a session of an AI agent into
the one status on its tile: facts go in, a status comes out. What it promises is the spec `agent-sessions`.

## What is in it

| File | What it does |
|---|---|
| `packages/agents/src/facts.ts` | The shapes: what a source says about a session |
| `packages/agents/src/status.ts` | The table: facts in, status out. One pure function |
| `packages/agents/src/identity.ts` | What names a session, when a reading belongs to one, and its id for the clients |
| `packages/agents/src/history.ts` | What takes more than one reading: an unread result, a dialog, since when |
| `packages/agents/src/sessions.ts` | The sessions of one source over time: which one a reading belongs to, how it ends, when it is old |
| `packages/agents/src/check.ts` | What a source gave, checked once and copied |
| `packages/agents/src/sources.ts` | Reads every source by itself, each with its own timer, limit and state. What the hub uses |

There is no reader of a real agent here yet. B-109 brings the first.

## Rules

- **Nothing here writes to a session,** starts an agent or changes a file of one. It only looks.
- **It opens no port, prints nothing and logs nothing.** A fault goes to the function that the hub hands in. The text of
  an error can hold a path or a credential, so it is in no state that a client can get.
- It imports the types of `contracts`, `core` for its errors, and Node built-ins. No zod: `pnpm boundaries` refuses it.
- **`null` means "the source cannot say".** It is never the same as "no", "none" or "over". A new fact gets a `null` too.
- **A status comes from the table only.** A reader hands in facts and never a status.
- **Only a process that is gone, or the word of the source, ends a session.** A session that is missing from a list, a
  folder that is not there and a read that failed say nothing about it.

## Rules for a reader

A time limit protects the other sources only from one that waits. Nothing checks these rules, so a review has to:

- **One file read open at a time.** Node reads files with four threads that the whole hub shares. Four reads that hang,
  such as on a share that does not answer, stop every other one, also after they were aborted.
- **What can block runs in a process of its own,** which is ended at the limit: a foreign database, a file of unknown
  size, a path that is not on a local disk. Code that does not give the thread back stops the hub, and then no timer
  runs either.
- **It says what it knows of the process of each session in `held`** that is not in its list any more. Without that
  word such a session never ends, and only gets old.
- **It gives `finished: true` only for the turn that ended last,** and `null` when it cannot tell. That word alone makes
  "Done, not read".

## Checks

- `pnpm vitest run packages/agents`: needs no build.
- `pnpm mutation --only=agents` changes the code here on purpose, and a pull request has to meet the threshold in
  `stryker.agents.config.mjs`. The model below is left out of it.
- `packages/agents/test/model.test.ts` is a small world in random order, with the rules written down a second time. After a
  change of a rule, run it with some hundred seeds: change `SEEDS` there, and change it back.
- `packages/agents/test/situations.ts` is the table of the situations that every agent has to get right. **An item that
  brings a reader runs it on its recording.**
