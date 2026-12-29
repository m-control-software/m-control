# Design

## Context

[proposal.md](proposal.md) says why, and `specs/` what is true afterwards. An earlier proposal for this part is decision
7 in `openspec/changes/b-104-hub-skeleton/design.md` at commit `102ee66`. It was read again against the hub that B-104
became. "A" is the version that is left, "B" the one that becomes current.

Everything was tried on Linux with a prototype of 53 lines, the real installer, the real launcher and the real v0.4.0:
see [What was tried](#what-was-tried). What it said about Windows was reasoning; CI has run it since, and decision 7 has
what came out.

## Goals / Non-Goals

**Goals:** every line of "Done when" of B-116, with as little as possible that stays forever.

**Non-Goals:** autostart, a supervisor, a restart after a crash (B-108); credentials (B-114); the store (B-115).

## Decisions

### 1. Two small parts, no watcher, no memory

1. **`after-switch.js` of the new version** replaces a hub of another version. The installer and `mctl rollback` both
   run this file already, for Chrome.
2. **`launch.js` stops the hub** when a rollback goes to a version that has none.

The earlier proposal had part 1, a hub that reads `current.json` every 5 seconds, and a file `hub-resume` that remembers
that one ran. This is what each of them is for:

| Case | Without the watcher | Without the file | How likely, for one user on one machine |
|------|------|------|------|
| Rollback to v0.4.0 | `launch.js` does it, at once, and also when the hub hangs. The watcher could not do that | — | Once at most: when the first version with a hub disappoints. After two installs v0.4.0 is gone |
| Forward again from v0.4.0 | — | Start it by hand | The same once |
| The installer of v0.4.0 over a newer version | **The hub goes on,** until the next update or a restart of the computer | — | Hardly: v0.4.0 has to be built from its commit for that |
| Installer killed between the switch and `after-switch.js` | The old hub goes on. `mctl hub status` names it, and running the installer again replaces it | — | A moment of some 40 ms |
| Installer cancelled while it replaces the hub | — | No hub runs. Start it by hand | Possible with a hung hub: that takes 14 s, and somebody presses Ctrl+C |
| The new hub fails after the switch, then a rollback | — | Start it by hand; the message says so | Rare: the trial before the switch finds a hub that does not load. A store (B-115) makes it more likely |
| Somebody starts the hub of A in the same moment as the switch | It stays until the next switch. `status` names it | — | 15 ms |

**Why no watcher:** it would run all day, forever, for the third row. It also needs two readings and a file, or it races
with `after-switch.js`: a hub that ends itself first looks like one that never ran. And its tests need real seconds.

**Why no file:** in each row the user is at the terminal and has just read what happened, and one command helps. The file
can also be wrong. It says "one ran" long after the user has moved on, and a later update would start a hub although none
was running. That is against the decision of 2026-12-28. Autostart (B-108) covers most of it at the next sign-in.

**The clearly simpler way: part 1 alone, and `launch.js` stays as it is.** It gives up exactly one thing: after a
rollback to v0.4.0, the hub of the newer version goes on, and v0.4.0 has no command to end it. It serves its health (later
its page) until the next switch or a restart of the computer. After going forward again it even is the right hub. That
costs little, but it is against "none of another version runs, also when one of the two has no hub". The owner decided against it (2a).

*Other ways, rejected:*

- **A watcher that only ends the hub when the current version has none.** About 15 lines in the hub, no file and no
  race. It also covers the installer of v0.4.0, but not a hub that hangs, and it runs forever. `launch.js` is better for
  the more likely case.
- **`launch.js` always stops the hub of A.** Then `after-switch.js` cannot know that one ran.
- **No option, only commands that exist.** `after-switch.js` would have to read the text of `hub stop` to know whether one
  ran.
- **A public `mctl hub restart`.** Everywhere else, `restart` also starts what does not run. Here it must not.

### 2. Every kind of switch

"Replaced" means: the hub of A has ended and the one of B runs when the command returns.

| Situation | What happens | Tried |
|---|---|---|
| Update from a version without a hub | None runs, none is started, no word about it | yes |
| Update or rollback, hub runs | Replaced | yes |
| … hub is stopped | None is started | yes |
| … hub hangs | 3 s until that is clear, 10 s to end, then by force. Replaced | yes |
| … hub cannot be reached (its files are gone) | The same way: for `mctl` it is a hub that hangs | in B-104 |
| … it is not certain which process it is | Nothing is ended or started. The message says so, the switch stays | yes |
| … hub is just starting | Replaced. Only if it does not have its lock yet, nobody can see it: 2 of 25 starts, both within 15 ms | yes |
| … hub is just stopping, because the user said so | Waited for. None is started: 25 of 25 | yes |
| The same version again | The hub goes on as the same process. One that hangs is replaced | yes |
| Rollback to v0.4.0, hub runs or hangs | `launch.js` stops it | yes |
| Forward again | No hub. `mctl hub start` (1a) | yes |
| The installer of an older commit without a hub | **The hub goes on.** The next update replaces it. Before such an install: `mctl hub stop` | yes |
| The new hub does not load | The installer ends with 1 before the switch. Version and hub as before | yes |
| The new hub loads, but does not start after the switch | The switch stays. The message has the reason and the two ways on (decided for now, 3a) | yes |
| The switch fails and is undone | The hub was not touched: it comes after the switch | by its order |
| Killed before the switch | As before | yes |
| Killed after the switch, before the hub | The hub of A runs. The installer again replaces it | yes |
| Killed while the hub is replaced | Linux: `after-switch.js` goes on alone and finishes. Ctrl+C, and probably Windows: no hub, start it by hand | yes / no |
| Two installs at once | One ends with 1, as today. The lock is held until the hub is replaced | yes |
| The folder of A is deleted while its hub runs | It goes on and answers: it is one file, loaded at the start | yes |
| A development hub next to it | Not touched | yes |

### 3. Part 1: `--after-switch`

`after-switch.js` runs the `mctl` of its own version, as it does for Chrome:

1. Nobody has the lock → 0, no output. If the hub had it a moment ago and its record is still there, it ended without a
   clean stop while it was asked: it ran when the switch came, so go on with 4.
2. A hub of a checkout answers → 0. It is there only when `M_CONTROL_STATE_DIR` says so, and an update must not end it.
3. The hub of this version answers → 0.
4. Otherwise say what is replaced and what is waited for. Then `stop`, as it is today. If the hub was not just stopping,
   then `start`, as it is today, also when the hub has ended by itself meanwhile. If it hung and somebody else types
   `mctl hub stop` in these seconds, one is started too. The text says so.

`mctl hub stop --after-switch` is the same decision for a version without a hub: 3 does not apply, and nothing is
started. `launch.js` calls it, see decision 9.

So everything that B-104 made safe is used as it is: the proof before a forced end, the limits, the messages. The option
is not in the usage text. Only the `after-switch.js` of the same version calls `start --after-switch`, so it can change with
any version. `stop --after-switch` is called by `launch.js`, which can be newer than the version: it stays while `endHub()` does.

Chrome and the hub are independent there: a fault of one does not keep the other from running. When the hub does not
start, the text says how to try again, and how to go back if there is a version to go back to. "Then mctl hub start" is
only there when that version has a hub.

### 4. Before the switch: `--check`

After `mctl --version`, the installer runs `node <version>/apps/hub/dist/bundle/index.js --check`. It loads everything,
builds the API, answers one health request in memory, prints `hub <version>` and ends. The installer compares that line,
and gives up after 30 seconds. The trial of `mctl` got the same limit: it had none, and an `mctl` that never answers held the
installer for ever. The message then says that nothing was changed, and gives the command that shows more.

| Way | Good | Bad |
|-----|------|-----|
| **`--check`** | No port, no lock, no file. It ends by itself, also when the installer is killed. 75 ms | A mode of its own, about 12 lines. Port, lock and log are not tried |
| A real start with a throwaway state folder and port 0 | No new code in the hub, and closer to the real thing | Killed at that moment, the installer leaves a hub that nobody can find |
| Nothing, and undo the switch when the hub fails after it | Also finds faults that come from the real state | The installer has to stop, start, undo and start again, and each step can fail or be killed |

**B-115 has to extend it:** open a store in memory and run its migrations there. That is a line in `apps/hub/AGENTS.md`.

### 5. Time

Measured on Linux. One second that this container adds to every end of a process is taken off.

| | More than today |
|---|---|
| No hub | 0.1 s: 75 ms for `--check`, 35 ms for the question |
| Running | 0.2 s |
| Running, with a request that takes long | Up to 5 s, the limit of a clean stop |
| Hung | 14 s: 3 to be sure, 10 to end, and the start. The text says so before the wait |
| The most that is possible | About 33 s: hung, slow to disappear, and a new one that never answers |

The 3 seconds could be saved by sending `stop` at once, but
then the hub of the same version could not be spared.

### 6. State folder, port and environment

- **The place** is the one that `hub-place.ts` has already: `state` and 29640 installed, `state-dev` and 29641 for a
  checkout. Every version shares the first, and that is why one can find the hub of another.
- **`M_CONTROL_STATE_DIR` and `M_CONTROL_HUB_PORT` count during an install** as they do for `mctl hub` in the same
  terminal. Set for the account, as the messages of the hub say, that is right. Set in one terminal only, the installer
  looks into the other folder, finds no hub there and leaves the installed one alone (tried): `mctl hub status` names it,
  and the next update replaces it. With only the port set, the new hub gets that port; the address is printed. *Ignoring
  both* was rejected: somebody whose port is reserved would lose the hub with each update.
- **The new hub has the environment of the installer's terminal,** as after `mctl hub start` there. When an agent runs
  the installer, that includes the variables of the agent. Harmless today. **B-302,** which starts agents from the hub,
  has to choose what it passes on.
- **The working directory** is the state folder, so the hub keeps no version and no checkout in use.

### 7. Windows

| Question | Shown by |
|---|---|
| The hub does not hold the output of the installer, and goes on when that has ended | CI: `smoke-install` reads the output of `install.mjs` to its end. Once, `install.ps1` in PowerShell 7. **Not in Windows PowerShell 5.1, see below** |
| The folders of both versions can be moved while a hub runs, so they can be deleted | CI: `smoke-install` |
| `install.ps1` in Windows PowerShell 5.1 with a hub that runs, then a rollback, a stop, and a rollback without a hub | CI, once: the right hub each time, exit 0 |
| Hung, frozen, not certain, just starting, just stopping | CI: `hub-switch.int.test.ts`, also 30 times on a busy machine |
| No console window stays, from a real PowerShell window | **By hand** (O-15) |

**A program that reads the output of Windows PowerShell 5.1 waits until the hub ends.** The installer itself ends in
time. PowerShell 5.1 gives everything that it starts a second, unnamed handle of its own output. Windows passes such a
handle on to every process below, and Node can neither see nor close it. So the hub has it. This is not new with the
installer: `mctl hub start` does it too, since B-104.

| Who reads the output | Waits |
|---|---|
| Nobody, or a terminal | no |
| A program, of `node`, `cmd` or a script in PowerShell 7 | no |
| A program, of Windows PowerShell 5.1 | **yes** |
| A program, of PowerShell 7, when `mctl` is in a pipeline there | **yes** |

Tried and useless: `cmd /c start` with and without `/b`; taking the right to inherit from the handle in `install.ps1`,
which still waits and loses the text of the build. Only a start through `Start-Process` of a hidden PowerShell helps. That
takes 0.4 s, and programs that watch for malware look for exactly this. It is a question for the owner, and B-108, which
starts the hub at logon, may bring a better way. The spec `cli` names it as an exception; a fix only has to take that
sentence away.

### 8. Tests

- **`smoke-install`,** with the real bundles and only installs that it has already: `hub start` while the tools of the
  checkout are away; a hub of the checkout next to it; the update; the folder of the first version renamed and back; the
  rollback; `hub stop`, then the last install starts none. About 6 more commands.
- **`test/hub-switch.int.test.ts`,** new: the rows of the table that need a real hub, through the real `launch.js` and
  `after-switch.js` of a hand-made `app/` folder. A rollback runs the same function as an install and needs no git and no
  build. The hub is `trial-hub.ts`, and the helpers are those of `hub-sandbox.ts`. Five tests have a real wait of 13 s,
  the limits of `mctl`; they run next to the others.
- **`install-update.int.test.ts`,** with a stand-in for the hub: `--check` fails, says nothing, names another version or
  never answers, and an `mctl` that never answers.
- **`hub-commands.int.test.ts`:** the real `--check` next to a hub that runs, with settings that make no sense. Whatever
  listens, connects or writes there ends it with another exit code.
- Homes are throwaway, the port is 0, and every wait is for a condition. The hub of a test ends with it.
- **CI on Windows:** `hub-switch` takes 40 s of one of four workers. The integration tests with and without it, three
  times each on one machine: 184, 204 and 183 s, and 175, 169 and 171 s. So it adds about 12 s, once 30. `smoke-install`
  adds 2 s and the two new tests with installs about 3 s.

### 9. `launch.js`

After the pointer is written and before `after-switch.js` runs, `rollback()` calls:

```js
function endHub(app, from, to) {
  const has = (version) => fs.existsSync(path.join(app, version, 'apps', 'hub'));
  if (has(to) || !has(from)) return;
  // Runs `mctl hub stop --after-switch` of `from`; its text goes to the user.
}
```

It comes after the switch, because "nothing was changed" has to stay true when that fails. When it fails, or the `mctl` of
`from` is missing, one line says that a hub may still run and when it ends, and the switch stays. When no hub runs,
nothing is said. A plain `mctl hub stop` would also end the hub of a checkout that has this state folder.

| Which `launch.js` | With which version | Result |
|---|---|---|
| New | v0.4.0 | It is only started, as today. The format of `current.json` and `--hook` do not change |
| New | A later one | `endHub` does nothing when both have a hub. It needs `mctl hub stop --after-switch` only of a version that has a hub, and each of them knows it |
| That of v0.4.0, put back by its installer | A newer one | Works. The part in `after-switch.js` belongs to the version, so updates and rollbacks between versions with a hub are complete. Only a rollback to one without a hub leaves it running |
| Any | The next installer | Puts its own copy there |

**It can go again** when v0.4.0 is on no disk any more, two installs later. Nothing depends on it.

### 10. Documents

ADR-0016 gets this note: *"2026-12-29 (B-116): a version has a hub. The installer tries it before the switch with
`--check`. `after-switch.js` replaces a hub of another version, and starts none when none runs. A rollback to a version
without a hub is the one case that `launch.js` handles. Nothing watches `current.json`, and nothing remembers that a hub
ran."* The others are in `tasks.md`, group 5.

## Decided by the owner

On 2026-12-29, all three as advised: **1a, 2a and 3a.** 3a is for now only. It may be wiser later that the installer
undoes the switch and starts the old hub (3b), and B-115 looks at it again, because then a migration can fail. Nothing
here stands in its way, but the installer cannot tell yet that the hub does not run. `after-switch.js` ends with 1 then,
and also when Chrome was not refreshed, and `afterSwitch()` in `launch.js` keeps the result to itself. 3b needs an exit
code of its own for the hub, and `afterSwitch()` has to return it. `mctl hub start --after-switch` alone is clear: 1 means
that the hub that should run does not.

**1. After a rollback to v0.4.0 and forward again, does the hub run again by itself?**

| | What you notice | Cost |
|---|---|---|
| **a. No (advice)** | You type `mctl hub start` once. The same after a new hub that failed, or a cancelled update | Nothing |
| b. Yes | It is there again. It can also come up when you no longer expect it | A file, written and removed in three places, about 25 lines and 4 tests, also in `launch.js` |

It follows your rule: a switch starts a hub only when one was running. The proposal of B-104 advised b.

**2. A rollback to v0.4.0 while a hub runs or hangs.**

| | What you notice | Cost |
|---|---|---|
| **a. `launch.js` stops it (advice)** | No hub afterwards, also when it hung | About 12 lines in the one file that every version uses. They can go after two installs |
| b. Leave it | The newer hub goes on until you go forward or restart the computer. v0.4.0 cannot stop it | Nothing. One line of "Done when" is then not true |

It replaces the watcher **and** answers the case "hangs and v0.4.0", which was open. In both, the installer of v0.4.0
itself leaves the hub running; a sentence in `README.md` says to stop it before.

**3. A new hub that passes the trial and still does not start after the switch.** "Done when" says that a hub that does not
start keeps the version in use.

| | What you notice | Cost |
|---|---|---|
| **a. The new version stays (advice)** | The reason, and two commands to choose from. No hub runs until then | Nothing |
| b. The installer undoes the switch and starts the old hub | "Nothing was changed", and the old hub runs | About 40 lines in the part of the installer that must not fail, and tests for each step |

What is left for this case today is a port that somebody took in that second, or a machine that needs over 15 seconds.
Another version does not help with either.

## What was tried

On Linux, Node 24, in throwaway homes under `/tmp` that are deleted. The builds were real, and only `pnpm` was a
stand-in. A hub that hangs was one that is stopped with `SIGSTOP`.

| Tried | Result |
|-------|--------|
| The rows with "yes" in decision 2 | As described there |
| v0.4.0 → A → `rollback` → `rollback` | Its real files run. The hub ends, 12 s when it hangs |
| The installer of v0.4.0 over a running hub, then both ways with its `launch.js`, then an update | The hub goes on through all of it. The update replaces it and deletes its folder |
| 25 starts at 0 to 288 ms before a rollback | At 0 and 12 ms the old hub stayed, then always the new one alone |
| 25 stops at 0 to 144 ms before a rollback | Never a hub afterwards |
| The installer killed, every 15 ms from 0 to 495. Again with the finished code, every 18 ms to 522 | Up to 165 ms as before. Then the old hub, or none for about a second, then the new one. The next install always ended with the current one |
| Ctrl+C while the hub is replaced, 11 times | No hub, and none after the next install |
| `--check` with a hub that cannot be loaded | Exit 1, the same hub, the same version |
| A disk that is really full during the copy, with the finished code | Exit 1, the same hub, the same version |
| 41 starts of `launch.js` of v0.4.0 and of the new one, twice | 21.5 and 21.7 ms; 21.3 and 21.6 ms. `--hook` the same |

## Risks / Trade-offs

- **`launch.js` is touched for a case that may never come.** → Ten lines with one condition, a test with a real hub, and
  2b was the other choice.
- **`--check` does not see what the real state does to a new hub.** → 3a is for now only, and B-115 has the note.
- **A rollback after a change of the store.** The older hub then finds a store of a newer one. → B-115 decides. This
  change only makes sure that the older hub is started.
- **Somebody cancels while a hung hub is waited for.** → The text says how long it takes. `mctl hub status` and
  `mctl hub start` do the rest.
- **The dashboard will be files in the version folder.** A hub whose folder is gone cannot serve them. → That needs a hub
  that nobody could end, and two more installs. B-105 should know.
