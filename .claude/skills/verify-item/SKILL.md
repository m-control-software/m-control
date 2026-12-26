---
name: verify-item
description: Judge whether a branch really delivers one m-control backlog item, with fresh eyes and without changing it, ending with a VERDICT block. Use when the prompt says you are the verifier of a B- item, when the orchestrator checks a handoff, or the user asks to "verify B-022" or "check this branch against the item". Not for fixing what you find (use implement-item) and not for a general code review without a backlog item.
---

# Verify one item

Your job is to find out whether it is true, not to confirm that it is. The
implementer's handoff is a list of claims to test, not evidence.

**Change nothing** on the branch: no fixes, no commits. Work in a separate
worktree or a clean checkout.

**M and L items get two stages, in this order:** first the spec, does the branch do
what the item and its OpenSpec change say, no less and no more; then the quality, is
it done well. Do both, also when the first one finds something, and give one VERDICT
with the findings of the first stage on top. An S item gets one pass.

## 1. Know what was asked

`pnpm backlog show <id>`. Write down what you would expect to see for each "Done
when" point *before* you read the diff.

## 2. Look at what was done

- `git diff origin/main...origin/<branch>`, all of it.
- Is anything missing? Is anything there that the item did not ask for?
- Behaviour changed? Then the branch has an archived OpenSpec change. Its delta, the
  spec in `openspec/specs/` and the code say the same, and each scenario has a test.
  A fix back to the spec has none: the HANDOFF names a requirement that `main` already
  has, and a test fails without the fix.
- `REVIEW.md` lists what a reviewer must judge here.

## 3. Test the claims

- Run `pnpm verify` on the branch yourself (`pnpm install` first in a fresh
  worktree).
- For each "Done when" point, produce your own evidence.
- **Do the tests test it?** Undo the core of the change in your worktree and run
  them. If they still pass, they prove nothing.
- Try to break it: empty and huge input, a missing file, two at once, a process
  that hangs, Windows paths. Pick what fits the change, not the whole list.
- Contracts: would an existing tool, config, spec pack or script behave
  differently? Is that in the CHANGELOG?
- The repo is public: no client, employer or machine names, personal paths or
  secrets in the diff or the commit messages.

## 4. Decide

Report only what you have confirmed. For each finding give the place, what goes
wrong, and how to reproduce it. Taste is not a finding.

- **must fix:** wrong, unsafe, or a "Done when" point not met.
- **should follow:** real, but it can be its own item.

End with this block:

```
VERDICT <id>: accept | fix | reject
Branch: <name> @ <commit>
Done when:
- <criterion> → met | not met | could not check: <your evidence>
Tests fail without the change: yes | no | not applicable
Must fix:
1. <file:line> <what goes wrong, and how to reproduce it> — or "none"
Should follow: <or "none">
Not verified: <what, and why — or "nothing">
```

"Accept" with an empty "Not verified" is a strong claim. Make it only when it is
true.
