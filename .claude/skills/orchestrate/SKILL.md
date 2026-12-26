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
pnpm backlog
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
pnpm backlog show B-024
pnpm backlog prompt B-024 --role=implementer
pnpm backlog set B-024 doing --branch=<branch from the prompt>
```

The script fills in the item. You fill in "From the orchestrator", which is
where your overview is worth something: files to start from, decisions already
made, what a parallel session is touching, traps you know about, and what this
environment cannot verify. Read the relevant code before you write it. If you
have nothing to add, say that instead of padding.

When the item changes behaviour, say so and name the OpenSpec change
(`b-NNN-<slug>`). The steps are in `implement-item`.

Give the owner the finished prompt in one copyable block, and one line on where
to run it. Start sessions yourself only when they ask you to.

## 4. Check what comes back

**A proposal comes first for an M or L item that changes behaviour,** and for an S
item that adds a tool, breaks a contract or has a contract choice that your prompt
left open. The session stops with a draft pull request. Read the proposal and its
delta specs, give the owner the gist and your advice, and get their yes. Then the
same session goes on.

Never accept a handoff on its word.

1. Look at the diff: `git diff origin/main...origin/<branch>`.
2. Judge it with `verify-item`. How much depends on the risk:
   - **S:** do it yourself.
   - **M, or anything touching a contract, security, stored data or devices:**
     someone fresh does it. Use the `verifier` agent where the assistant
     supports agents, or give the owner a prompt from `--role=verifier`.
     Prefer a different model from the one that wrote the code.
3. Decide: accept, fix, or stop.
   - **Fix:** `pnpm backlog prompt <id> --role=fixer --branch=<branch>`, with
     the findings numbered. Send only what must change before the merge; the
     rest becomes a new item or nothing.
   - **Stop** after two rounds of fixes. The item is probably wrong, not the
     code. Rethink it with the owner.

## 5. Merge

Merging needs the owner's go, for each item or as a standing approval they
gave in this session.

The implementer opens the draft pull request. If there is none, open it yourself
(step 0). Opening one is not an approval to merge.

From a cloud session, merge the pull request through the API. Never rebase the
branch and never force-push it: that replaces the commits that were checked.

```bash
R=repos/<owner>/<repo>
# 0. Only when the branch has no pull request. body.md holds the HANDOFF block.
gh api -X POST $R/pulls -f base=main -f head=<branch> -f title="<title>" -F body=@body.md -F draft=true
# 1. Bring the branch up to date with main. 422 "no new commits": it already is.
gh api -X PUT $R/pulls/<n>/update-branch -f expected_head_sha=<checked commit>
# 2. The commit to merge. The update runs in the background: look again until it changes.
gh api $R/pulls/<n> --jq .head.sha
# 3. Both CI jobs, on exactly that commit.
gh api $R/commits/<sha>/check-runs --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
# 4. Draft to ready. This endpoint exists only in cloud sessions.
gh api -X POST $R/pulls/<n>/ccr/ready_for_review
# 5. Merge that commit and no other.
gh api -X PUT $R/pulls/<n>/merge -f merge_method=squash -f sha=<sha>
```

- Go on from step 3 only when `pnpm verify` and `pnpm verify (Windows)` are both
  `completed` and `success`. A merge from `main` is a new commit, so an earlier
  green run does not count.
- When step 1 reports a conflict, the branch goes back to a fixer, who merges
  `main` into it.
- When step 5 answers 409, the branch has moved. Look at what is new, then start
  again from step 2.

A local session may do the same with the buttons on GitHub, or merge or
fast-forward the branch into `main` after `pnpm verify`, as ADR-0012 allows.

Then run `pnpm backlog set B-024 done`. Add the commit to the item in
`BACKLOG.md`, tick off anything it settles in the owner's list, delete the branch,
and look at CI. A red `main` comes before any new work.

A Claude Code cloud session can push branches only. Deleting a branch or pushing a
tag ends in HTTP 403. Do not look for a way around it: give the owner the command,
and finish the rest.

`BACKLOG.md` status changes are the one thing you may commit to `main`
without asking: `chore(backlog): …`, after `pnpm backlog check`.

## 6. Keep it light

The process must cost less than the mistakes it prevents.

- An S item is one prompt, one session, one check. No extra documents.
- New ideas go to the "Ideas" section, not into the item in flight.
- A new rule or gate needs a mistake that actually happened, and its cost.
- When a phase closes, check its exit criterion in ROADMAP §4 by using the
  product, not by counting items.
