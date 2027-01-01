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

## The owner can be wrong, and so can you

The owner asked for this: an answer from them is input to check, not a fact. They can
miss a point, write unclearly, or have understood your question differently. Before you
act on an answer:

- **Hold it against the whole context:** the question you asked, the item, the design, the
  decisions, the code, and what they said before. Does it answer the question you meant?
- **Say how you read it** when it can be read in two ways or leaves a part open. Ask again
  when the wrong reading would be expensive or hard to undo.
- **Disagree before the work starts,** not after: name the conflict or the risk, its cost,
  and what you would do instead. Then it is their decision. Record it, with the reason.
- **Check your own advice again** when an answer removes a reason behind it. B-103 nearly
  skipped its comparison because the advice assumed that the owner reviews the code.
- **Ask so that a short answer is safe:** one decision per question, what each option leads
  to, and no term they have not seen.

Agreement needs no comment, and doubt needs a reason: do not invent objections.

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
to run it. Start sessions yourself only when they ask you to, or in a batch.

### A batch, with subagents

The owner can approve several items at once. Then you run the implementer and the
verifier yourself, as subagents, and nobody carries blocks between sessions.
**Quality comes before speed: a batch saves copying, never a check or a question.**

1. **Before it starts,** read the items and the code they touch. Ask everything you
   can foresee in one go, each with options and your advice. Name the items, their
   order, the models, what you will merge without asking, and what the owner has to
   look at. Check the answers as above, and say what they change. Start after their
   yes. Take 3 to 5 items, fewer when they are risky.
2. **For each item,** start the implementer in a worktree of its own with the prompt
   from above. Then check it as in section 4, and start a verifier. It gets the item,
   the branch and the facts you checked, never how the implementer got there. Fixes go
   back to the same implementer.
3. **Put each VERDICT into the pull request,** word for word.
4. **Stop and ask** when you are not sure, and always when
   - a decision is missing that is hard to reverse, or a contract would break;
   - security, credentials or the owner's data are at stake and the prompt does not
     settle it;
   - the item or its spec turns out to be wrong, or the work grows beyond it;
   - it is about how something looks or feels;
   - the implementer and the verifier disagree, and no test can settle it.

   Never guess to keep going. Meanwhile, go on only with items that do not depend on
   the answer.
5. **At the end, one report:** what is merged, what waits, what to check on a device,
   and which decisions come next.

While it runs, send the owner short news when something is decided, done or stuck, so
that they can step in. In a cloud session, read [cloud.md](cloud.md) before you start the
first agent.

Start a batch in a new session: a long chat costs more and remembers less (section 6).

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
     The verifier's model is at least as strong as the author's: the strongest one
     for contracts, security, stored data and architecture. When both are equally
     strong, prefer a different one. A weaker model may write what a stronger one
     has planned and will check.
3. Decide: accept, fix, or stop.
   - **Fix:** `pnpm backlog prompt <id> --role=fixer --branch=<branch>`, with
     the findings numbered. Send only what must change before the merge; the
     rest becomes a new item or nothing.
   - **Stop** after two rounds of fixes. The item is probably wrong, not the
     code. Rethink it with the owner.

## 5. Merge

Merging needs the owner's go, for each item or as a standing approval they
gave in this session. In a batch, their yes to a proposal is also the go for its merge,
when the verifier accepts and CI is green on both systems, on exactly that commit. **Not when the
result differs from the proposal:** then list what a user notices, and ask first.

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
# 3. The checks of both systems, on exactly that commit.
gh api $R/commits/<sha>/check-runs --jq '.check_runs[] | [.name, .status, .conclusion] | @tsv'
# 4. Draft to ready. This endpoint exists only in cloud sessions.
gh api -X POST $R/pulls/<n>/ccr/ready_for_review
# 5. Merge that commit and no other.
gh api -X PUT $R/pulls/<n>/merge -f merge_method=squash -f sha=<sha>
```

- Go on from step 3 only when `pnpm verify` and `pnpm verify (Windows)` are both
  `completed` and `success`, and the three `Ubuntu, …` and four `Windows, …` checks are
  too. The first two are common results, which GitHub makes only when the parts have ended.
  After a re-run on the same commit they are missing until then, or still the old ones, and
  also for some seconds after the last part has ended. A merge from `main` is a new commit, so an earlier green run does not count.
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
without asking: `chore(backlog): …`, after `pnpm backlog check` and `pnpm leaks`.

## 6. Hand over to a new session

You cannot measure how full your context is, so go by what you can see. **Propose a new
session** when nothing is in flight and one of these is true:

- a batch has ended, or an M or L item is merged and the next one is as big;
- this chat was summarized once. Details are getting lost from then on.

Never in the middle of an item or while an agent works: finish that first. The owner
decides. When they say yes:

1. **Empty the chat into the repo.** Go through what was decided, found or promised here,
   and put into `BACKLOG.md` what is only in this chat. Read it as somebody who was not
   here: a file that the owner attached, a folder in `/tmp` and the notes of an agent do
   not reach the next session, so say how to get them again.
2. **Leave nothing behind:** no agent that runs, no commit that is not pushed, CI on
   `main` looked at.
3. **Give the owner one prompt to paste,** with only what the repo does not say:
   - the role, and that the state is in `BACKLOG.md`;
   - the items they want next, in order, and what they have approved already;
   - which models they have at the moment;
   - what the next implementer and verifier should look at first, and what you are least
     sure about;
   - what waits for the owner.

   A line that you would write into every such prompt belongs into this skill. Put it
   here instead.
4. **Say that this session is over.** Two orchestrators at once get into each other's way
   in `BACKLOG.md`.

## 7. Keep it light

The process must cost less than the mistakes it prevents.

- An S item is one prompt, one session, one check. No extra documents.
- New ideas go to the "Ideas" section, not into the item in flight.
- A new rule or gate needs a mistake that actually happened, and its cost.
- When a phase closes, check its exit criterion in ROADMAP §4 by using the
  product, not by counting items.
