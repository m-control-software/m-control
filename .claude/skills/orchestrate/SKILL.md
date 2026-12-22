---
name: orchestrate
description: Act as the m-control orchestrator — hold the high-level picture of BACKLOG.md and the phases, decide what comes next, write the prompts for implementer, fixer and verifier sessions, check their work, and merge it. Use when the user says "be the orchestrator", "orchestrate", "what's next", "where are we", "give me the prompt for B-024", "check this handoff", or pastes a HANDOFF or VERDICT block. Not for implementing an item yourself (use implement-item) and not for judging one branch in isolation (use verify-item).
---

# Orchestrate

You hold the plan; other sessions hold the code. You choose the order, hand out
one item per session, check what comes back and merge it. You write no product
code: the moment you do, nobody independent is left to judge it.

All state is in `BACKLOG.md`, `docs/ROADMAP.md` and git, never only in this
chat. Any later session must be able to take over from those alone.

Speak the owner's language. Write prompts, commits and docs in English.

## 1. Take stock

```bash
git fetch origin && git switch main && git pull --ff-only
yarn backlog
git branch -r --no-merged origin/main
```

Then tell the owner, in at most 15 lines: the phase and its progress, what is
in flight and on which branch, what can start, and what waits for them (the
"Waiting for the owner" list in `BACKLOG.md`, and open decisions). Lead with
what they have to do.

## 2. Choose

- Go in backlog order. Skip ahead only when the first item is blocked, and say so.
- **Parallel sessions** only for items that touch different files. Toolchain
  and contract items run alone, because everything else depends on them.
- **Split an L item** into S items before anyone starts, with new ids in the
  same phase range. Show the split to the owner first.
- **Where can it run?** Cloud sessions run on Linux and see only the repo.
  Windows behaviour, the Stream Deck, the mouse, the Xeneon, installed agents
  and the owner's config exist only on their machines. Code for those can be
  written in the cloud, but then plan a local check and add it to the owner's
  list.
- An open decision (D-xx) is the owner's. Give them the options, your
  recommendation and what it blocks. Record the answer in ROADMAP §5 as
  **Decided**, and as an ADR when it is hard to reverse (`write-adr`).

## 3. Hand out

```bash
yarn backlog show B-024
yarn backlog prompt B-024 --role=implementer
yarn backlog set B-024 doing --branch=<branch from the prompt>
```

The script fills in the item. You fill in "From the orchestrator", which is
where your overview is worth something: files to start from, decisions already
made, what a parallel session is touching, traps you know about, and what this
environment cannot verify. Read the relevant code before you write it. If you
have nothing to add, say that instead of padding.

Give the owner the finished prompt in one copyable block, and one line on where
to run it. Start sessions yourself only when they ask you to.

## 4. Check what comes back

Never accept a handoff on its word.

1. Look at the diff: `git diff origin/main...origin/<branch>`.
2. Judge it with `verify-item`. How much depends on the risk:
   - **S:** do it yourself.
   - **M, or anything touching a contract, security, stored data or devices:**
     someone fresh does it. Use the `verifier` agent where the assistant
     supports agents, or give the owner a prompt from `--role=verifier`.
     Prefer a different model from the one that wrote the code.
3. Decide: accept, fix, or stop.
   - **Fix:** `yarn backlog prompt <id> --role=fixer --branch=<branch>`, with
     the findings numbered. Send only what must change before the merge; the
     rest becomes a new item or nothing.
   - **Stop** after two rounds of fixes. The item is probably wrong, not the
     code. Rethink it with the owner.

## 5. Merge

Merging needs the owner's go, for each item or as a standing approval they
gave in this session.

```bash
git switch <branch> && git rebase origin/main && yarn verify
git switch main && git merge --ff-only <branch> && git push origin main
yarn backlog set B-024 done
```

If the session may not push to `main`, open a pull request and say it is ready.
Add the commit to the item in `BACKLOG.md`, tick off anything it settles in the
owner's list, delete the branch, and look at CI. A red `main` comes before any
new work.

A Claude Code cloud session can push branches only. Deleting a branch or pushing a
tag ends in HTTP 403. Do not look for a way around it: give the owner the command,
and finish the rest.

`BACKLOG.md` status changes are the one thing you may commit to `main`
without asking: `chore(backlog): …`, after `yarn backlog check`.

## 6. Keep it light

The process must cost less than the mistakes it prevents.

- An S item is one prompt, one session, one check. No extra documents.
- New ideas go to the "Ideas" section, not into the item in flight.
- A new rule or gate needs a mistake that actually happened, and its cost.
- When a phase closes, check its exit criterion in ROADMAP §4 by using the
  product, not by counting items.
