# B-133: Record the session files of Claude Code, without anything personal

**Approved by the owner on 2026-12-31, and built.** Nothing was recorded yet: that is O-16. What is different from this
text is in the design, ["What the building changed"](design.md#what-the-building-changed). A second model attacked the first draft and
tried much of it with the real Claude Code on Linux; this is the corrected text
([what the attack changed](design.md#what-the-attack-changed)). [design.md](design.md) has the details.

## What happens, in short

1. **On your screen.** You run one script in a window of its own. It makes an empty folder, tells you to start Claude
   Code in it, and then shows one situation after the other: what to type, what to wait for, when to press Enter.
   When you press Enter too early, it says what it has not seen yet. About an hour for all of it, in two parts.
2. **What it looks at.** Only the session of that empty folder. Of any other session on the computer nothing is
   written: not that it is there, not when it did something.
3. **What it writes.** One text file next to that folder. In it are stand-ins (`P1` for a process number, `S1` for the
   id of a session, `D1` for the folder), times as milliseconds since the start, and words of Claude Code such as
   `busy`. No prompt, no answer, no path, no name, no day and hour. Nothing else is written anywhere.
4. **What you see before it leaves your computer.** At the end the script shows every word and every name of a field
   that it has not seen before, the longest on top, and asks about each. Then it shows where the file is.
5. **Who looks before it is public.** You attach the file in the session of the orchestrator. A model that did not
   write the script reads it there, runs the check on it, and only then commits it.

## Questions for the owner

Answered on 2026-12-31, as advised: 1a, 2a, 3a, 4a, and no hooks.

### 1. On which computer do you record?

| | What it leads to |
|---|---|
| **a. A private Windows computer that has Claude Code** (advice) | Everything is recorded there. The work machine is not needed for this item |
| b. The work machine | Works with the same script. The rule of point 2 above is what makes it possible, and it has a test of its own. What is left for the review are names of fields that Claude Code may have only there |

The computer needs Node 20 or newer and the one file of the script: no checkout, no install, no administrator rights.

### 2. How does the recording get into the repository?

The repository is public, so a push cannot be taken back.

| | What it leads to |
|---|---|
| **a. You attach the file in the session of the orchestrator** (advice) | As in point 5 above. Nothing is public before a second reader has seen it |
| b. You push it on a branch yourself | The second reader comes after it is public. Before that there are only the script, the check and you |

### 3. A word that the script does not know: who decides?

Claude Code names a status, a reason for a wait and a kind of line in a log with words, and nobody has the full list.
The script starts with the words that were seen on Linux. A new one is what B-203 wants most, and also the one place
where a text could slip through.

| | What it leads to |
|---|---|
| **a. The script asks you at the end** (advice) | In the file the word is `other-1`. At the end you see each new one once and answer y or n; the answers are the last line of the file. Probably a handful |
| b. Never kept | The safest. B-203 then learns that there is a new word and not which. To learn it, the list is changed in a pull request and you record again |

### 4. All of it, or the short run first?

| | What it leads to |
|---|---|
| **a. All 21 situations, in two parts with a break** (advice) | About 45 to 60 minutes in a terminal, then about 15 for the desktop app and VS Code, on the same day or another. B-109 and B-203 both have what they need |
| b. The short run of 9 situations first | About 20 minutes. Enough for B-109, which shows the tiles. B-203 waits for the rest. Each run starts with a new session, so the second sitting costs the short run again |

The design has a table of what stays unknown without each situation, so you can also leave single ones out.

**Decided without a question, as advised and agreed by the attack: no hooks in this recording.** A hook gets the
prompt and the folder, and to record one, hooks have to be installed into your settings, which B-202 builds.

## Why

Every session file in the tests of today is invented. B-109 and B-203 both need to know what Claude Code really
writes, and both read the same files, so one recording serves both. The files hold a credential, and next to them are
the folders, names and prompts of the owner; the repository is public. So the question of this item is less "how to
record" than "how nothing personal can get in, and who proves it".

## What Changes

- **A recorder**, one script with no dependencies: `node scripts/record-claude-sessions.mjs`. A guide on the screen
  and a file that is only appended to. No raw copy of anything, ever.
- **It writes only what a list names**, each value made new: a stand-in, a relative time, a word of the list. It never
  goes into a value that it does not know, never writes a text of a message, and never opens a `.key` file.
- **Nothing about a session outside of the empty folder,** as one rule with one test: a recording is the same, byte
  for byte, whether another session ran next to it or not.
- **A check in `pnpm verify`,** `pnpm leaks`. In every tracked file: paths with a user's folder, mail addresses, the
  shapes of tokens. In a recording: every field has its own rule for what its value may be.
- **Docs:** how a recording is made and handed over, the hard rule, what a reviewer of a recording reads, the new
  step, `CHANGELOG.md`.

## Size: this is an M

The item says S. With the guide that compares what it saw, 21 situations and a check that knows every field, it is an
M, and the attack says the same. Moved out to keep it there:

- **To B-109, their first user:** the small reader that turns a recording back into files for a test, and the reused
  PID that is made from a recording, with its example file.
- **Gone:** the note about other folders of Claude Code, and the call of `claude --version`: the version is in the
  session file.

## No spec changes

`openspec/specs/` says what a user of `mctl`, a tool or a client of the hub can observe. A script for the owner and a
check in `verify` are neither. So this change has **no capability and no delta**: `.openspec.yaml` says
`skip_specs: true`, which is what the tool has for this case, and `pnpm specs` accepts it.

## Not in it

- **The recording itself** is O-16, by the owner.
- **Hooks**, and any reader of a real session (B-109, B-203).
- **What the recording says about the rules of B-201.** One finding of the attack is for B-203
  ([a menu in a turn](design.md#for-b-203-a-menu-that-is-opened-in-a-turn)).
- **Linux and macOS** as a place to record. The script runs there for its tests, without start times of processes.

## Impact

- New: `scripts/record-claude-sessions.mjs`, `scripts/leaks.mjs` with its rules, their tests in `test/`.
- Changed: `scripts/verify-steps.mjs` and the part of CI that runs the cheap steps, `package.json` (the command), the
  docs above. `test/agent-config.test.ts` proves that no part of CI leaves the new step out.
- `pnpm verify` gets about one second longer (tried twice with throwaway code: 0.24 s and 0.5 s over all tracked text
  files).
- No dependency, no change of a contract, a spec, the hub or `mctl`.
