# B-133: Record the session files of Claude Code, without anything personal

**This is a proposal. No code of it exists, and nothing was recorded.** [design.md](design.md) has the details: what
a recording looks like, how it is run, and who proves what.

## Questions for the owner

Words: a **recording** is the file that the script writes while you play the situations. A **stand-in** is what the
script writes in place of something of yours: `P1` for a process number, `S1` for the id of a session, `D1` for a
folder. The **list** is the list of fields and words that the script may write as they are.

### 1. On which computer do you record?

Open since O-16: whether you have Claude Code on a private Windows computer. The script is the same for both answers.

| | What it leads to |
|---|---|
| **a. A private Windows computer** (advice) | Everything is recorded there, once. The work machine is not needed for this item: the policy there blocks hooks, and this recording has no hooks (question 4) |
| b. The work machine | Works too. The script follows only sessions that run in the one empty folder it makes, so your other open sessions are not even counted. What stays is what the review is for: the names of fields that Claude Code has there and nowhere else |

The computer needs Node 20 or newer and this one script: no checkout, no `pnpm install`, no administrator rights.
What is missing there (the desktop app, VS Code with the extension of Claude) is skipped with one key and can be
recorded later, on either computer, as a second file.

### 2. How does the recording get into the repository?

The repository is public, so a push is the moment from which nothing can be taken back.

| | What it leads to |
|---|---|
| **a. You attach the file in the session of the orchestrator** (advice) | A model that did not write the script reads it there, before anything is public, and commits it. You look at the summary on your screen before you attach it |
| b. You push it on a branch yourself | Simpler for you, but the second reader comes after it is public. Then the script and the check are the only proof before the push |
| c. A second reader on your computer | An agent there reads the file before you push. It costs you a second session, and that agent has your whole machine around it |

### 3. A word that the script does not know: who decides?

Claude Code names a status, a reason for a wait and a kind of line in a log with words, and nobody has the full list.
Such a word is what B-203 wants most from the recording, and it is also the one place where a text could slip through.

| | What it leads to |
|---|---|
| **a. The script asks you at the end** (advice) | Until then the word is only in memory, and the file has `other-1`. At the end you see each one once, as "a reason for a wait: `…`. Keep it? (y/n)". Some few questions, probably none to ten |
| b. Never kept | The safest. A new reason for a wait is then `other-1` for good: B-203 learns that there is one and not which. To learn it, the list is changed in a pull request and you record again |

### 4. Hooks in the same recording, for B-202?

| | What it leads to |
|---|---|
| **a. No** (advice) | B-202 records its own, on the private computer, when its proposal knows what it needs. A recording of today has room for such lines later |
| b. Yes | The script would have to write into your settings of Claude Code to install hooks, which is the job of B-202's installer, and what a hook sends has your prompt, the folder and the command in it: a second list, a second review. This item would be an M |

Another answer than the advice changes this much: 1b nothing in the code. 2b and 2c nothing in the code, only who
reads when. 3b removes the questions at the end, some 20 lines. 4b is another item.

## Why

Every session file in the tests of today is invented. B-109 and B-203 both need to know what Claude Code really
writes, and both read the same files, so one recording serves both (cut from them on 2026-12-31). The files hold a
credential, and next to them are the folders, names and prompts of the owner; the repository is public. So the
question of this item is less "how to record" than "how nothing personal can get in, and who proves it".

## What Changes

- **A recorder**, one script with no dependencies: `node scripts/record-claude-sessions.mjs`. It shows on the screen
  what to do next, one situation after the other, and looks at the session files meanwhile. It writes one file, line
  by line, and no raw copy of anything, ever.
- **It writes only what a list names.** A field that is not on the list is dropped and only its name is noted, and
  only where a name is a word of Claude Code and cannot be a key of yours. Ids, process numbers, folders and names
  become stand-ins, the same thing always the same one. Times become milliseconds since the start of the recording.
  A text of a message is never read into the output, and the `.key` files are never opened.
- **A check in `pnpm verify`,** `pnpm leaks`, with two parts. In every tracked file: paths with a user's folder, mail
  addresses and the shapes of tokens. In every recording: each value has to be a stand-in, a number, or a word of
  the list, so anything else fails, also what no pattern knows.
- **A small reader for tests,** which turns a recording back into files and times that a reader can be run on, and a
  made-up example of a recording. B-109 and B-203 use both.
- **Docs:** how a recording is made and handed over (`docs/ai/CODING-GUIDELINES.md`), the hard rule
  (`docs/architecture/constraints.md` §3), what a reviewer of a recording reads (`REVIEW.md`), the new step
  (`CONTRIBUTING.md`, `AGENTS.md`), `docs/ROADMAP.md` §7, `CHANGELOG.md`.

## No spec changes

`openspec/specs/` says what a user of `mctl`, a tool or a client of the hub can observe. A script for the owner and a
check in `verify` are neither. So this change has **no capability and no delta**: `.openspec.yaml` says
`skip_specs: true`, which is what the tool has for this case, and `pnpm specs` accepts it. The proposal and the
design are here because the owner decides about personal data before code is written.

## Not in it

- **The recording itself** is O-16, by the owner.
- **Hooks** (question 4), and any reader of a real session (B-109, B-203).
- **Linux and macOS** as a place to record. The script runs there for its tests, without start times of processes.
- **The helper process for start times as a part of the product.** The recorder has a small one of its own; B-109
  decides about the one of the hub.

## Impact

- New: `scripts/record-claude-sessions.mjs`, `scripts/leaks.mjs` with its rules, `packages/agents/test/recording.ts`,
  `packages/agents/test/fixtures/golden/claude-code/example.made-up.jsonl`, their tests in `test/`.
- Changed: `scripts/verify-steps.mjs` and the part of CI that runs the cheap steps, `package.json` (the command), the
  docs above. `test/agent-config.test.ts` proves that no part of CI leaves the new step out.
- `pnpm verify` gets about one second longer (measured: 0.24 s for the patterns over all 747 tracked text files, on 2
  cores, before the start of Node).
- No dependency, no change of a contract, a spec, the hub or `mctl`.
