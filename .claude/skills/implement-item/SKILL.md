---
name: implement-item
description: Implement one m-control backlog item, or fix the findings on one, in a session of its own — test first, on its own branch, ending with a HANDOFF block for the orchestrator. Use when the prompt says you are the implementer or fixer of a B- item, or the user asks to "implement B-022", "do B-017" or "fix the findings on B-023". Not for choosing what to work on or merging (use orchestrate), and not for judging someone else's branch (use verify-item).
---

# Implement one item

One session, one item, one branch. The rules for code, tests and docs are in
`AGENTS.md`; this skill covers what is special about working for an
orchestrator.

## 1. Understand it before touching anything

- `pnpm backlog show <id>`, then the docs and code it names.
- Look at the code as it is today. The item may be older than the code.
- **Stop and ask** when the item contradicts the code or a decision, when "Done
  when" cannot be checked, or when the work is clearly bigger than its size. A
  question costs minutes; a wrong guess costs the whole session.
- If another skill covers the work (`add-tool`, `change-contract`, `write-adr`, …),
  read it now and follow it. The prompt approves the item, not every design choice
  in it.
- Then branch from the current `main`, with the name from the prompt.

## 2. Specify it, when behaviour changes

Behaviour is what a user, a tool or a script can observe. To change it, you need an
OpenSpec change. You need none for:

- a refactor, docs, tests or a dependency bump;
- a fix that brings the code back to what a spec already says. It needs a test that
  fails without it and a `CHANGELOG.md` entry, and the HANDOFF names the requirement.

For everything else:

1. **Propose** with `openspec-propose`. The name is `b-NNN-<slug>`, or `<slug>`
   without a backlog item. Write `design.md` only when there is a choice to explain:
   several modules, a new dependency, a migration, security. OpenSpec goes on
   showing it as missing; `pnpm specs` says whether the change is valid.
   An existing tool without a spec, like all of today's, gets one named after its id,
   with only the requirements that this change touches. Its purpose says that the
   README has the rest.
2. **M or L: stop.** Push the proposal, open the draft pull request, and end with
   its link and your open questions, without a HANDOFF. Go on in this session after
   the owner's yes. An S item stops here only at the gate of another skill:
   `add-tool` for the design of a new tool, `change-contract` for a breaking change or
   a choice that the prompt leaves open.
3. **Apply** with `openspec-apply-change`, test first: a test for each scenario, seen
   failing, then the code. `tasks.md` holds only what can be finished on the branch.
   A check that needs Windows or a device goes into the HANDOFF.
4. **Archive** with `openspec-archive-change`, on the branch, after the tests pass and
   before the HANDOFF. One merge then brings the code, the spec and the archived
   change. Always sync, never archive without syncing. If a capability is reported as
   blocked, fix the delta first.

The generated skills also stop after a proposal, and before an archive they ask about
a missing `design.md` and about syncing. The steps above are the answer; do not ask
again.

## 3. Build it

- Write the test first and watch it fail for the right reason. For a bug, that
  test is the reproduction.
- Make the smallest change that meets "Done when". Something else that needs
  fixing goes into the handoff, not into the diff.
- This repo is public. No client, employer or machine names, no personal
  paths, no secrets: in code, fixtures, commits or docs.

## 4. Prove it

- `pnpm verify` must pass. Quote its last line.
- If the item adds or updates packages, quote the result of `pnpm audit` in the
  HANDOFF.
- Go through "Done when" point by point and note the evidence for each.
- Say plainly what you could not check here, such as Windows, a device or a
  real agent. An honest gap is useful; a hidden one is not.

## 5. Hand it over

Commit with `Backlog: <id>` in the body, and push the branch. Then open one
draft pull request to `main`, or use the one of the proposal, with the block below
in its description. When you push again, update the block there. Never push to
`main`, never merge, and never change a status in `BACKLOG.md`.

End your last message with the same block, so it can be pasted to the
orchestrator:

```
HANDOFF <id>
Branch: <name> @ <commit>
Changed: <what is different now, in one to three lines>
Done when:
- <criterion> → <evidence: test name, command and output, file:line>
Verify: <last line of pnpm verify>
Not verified: <what, why, and how the owner can check it — or "nothing">
Found on the way: <problems outside this item — or "nothing">
```

## As a fixer

Same rules, narrower job.

- Reproduce each finding first, with a test where one can catch it.
- Fix only the numbered findings. Do not refactor around them.
- A fix that changes what the spec says corrects the spec in `openspec/specs/` and
  the delta in the archived change together. It gets no new change.
- If a finding is wrong, do not "fix" it. Say why, with evidence.
- Hand over the same block, and answer every finding by number.
