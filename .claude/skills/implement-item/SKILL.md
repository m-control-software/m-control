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

## 2. Build it

- Branch from the current `main`, with the name from the prompt.
- If another skill covers the work (`add-tool`, `change-contract`,
  `write-adr`, …), follow it. Its approval gates still apply: the prompt
  approves the item, not every design choice in it.
- Write the test first and watch it fail for the right reason. For a bug, that
  test is the reproduction.
- Make the smallest change that meets "Done when". Something else that needs
  fixing goes into the handoff, not into the diff.
- This repo is public. No client, employer or machine names, no personal
  paths, no secrets: in code, fixtures, commits or docs.

## 3. Prove it

- `pnpm verify` must pass. Quote its last line.
- If the item adds or updates packages, quote the result of `pnpm audit` in the
  HANDOFF.
- Go through "Done when" point by point and note the evidence for each.
- Say plainly what you could not check here, such as Windows, a device or a
  real agent. An honest gap is useful; a hidden one is not.

## 4. Hand it over

Commit with `Backlog: <id>` in the body, and push the branch. Then open one
draft pull request to `main` with the block below in its description. When you
push again, update the block there. Never push to `main`, never merge, and never
change a status in `BACKLOG.md`.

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
- If a finding is wrong, do not "fix" it. Say why, with evidence.
- Hand over the same block, and answer every finding by number.
