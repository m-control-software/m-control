# Proposal

## Why

`mctl` finds its hub by three names that anybody can work out from the path of the state folder. While no hub of the
user runs, another user of the same computer can take those names and play the hub (found in B-104's code, tried with
two users on a Windows runner in #49). `mctl hub status` and `start` then report that program as the hub, `mctl hub stop`
ends a process of the user that the program names, and the questions for a credential and a code go to it. With
`mctl hub open` (B-105) the browser would be sent to its page. The owner decided on 2026-12-29 to repair this before
B-105.

## What Changes

- **The hub proves itself.** At each start it makes a random proof, writes it into its record `hub.json`, which only
  this user can read, and sends it with every answer on the local channel. `mctl` never sends it.
- **`mctl` believes only an answer with that proof.** Anything else that sits in the place of the hub is reported as
  "another program has taken the place of your hub", with what to do. `mctl` uses no address, credential or code from
  it, asks it for no secret, and ends no process that it names.
- **`stop` ends by force only the process of the record,** and on Linux only when the system itself says that this
  process holds the lock.
- **A hub from before this change is not believed either** (the owner's answer to question 2). The message then says that
  it can also be such a hub, and how to end it by hand.
- **What stays:** while the other program runs, no hub of the user can start. That is the same as with the port today
  (B-114), and it is question 1 for the owner.

The change is additive: one more field in `hub.json` and in the answers of the channel, which an older `mctl` ignores.
No command, option or exit code is added. `launch.js`, which every version shares, does not change.

**Not part of this change:** `mctl hub open` and the page (B-105; `design.md`, decision 7, says what it has to call), the
port that another user can take while the hub is down (named in the README since B-114), a process of the same user
(B-114, decision 1: nothing stops it), and names that cannot be worked out (`design.md`, decision 2: an M item that
breaks older versions).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `hub`: the proof in the record and in every answer of the channel, and where it must never be.
- `cli`: what `status`, `start` and `stop` do with a program that cannot prove to be the hub, which process `stop` may
  end by force, and what the message says about a hub from before the proof.
- `installation`: what an install and a rollback do when another program has the place of the hub.

## Impact

- **Code:** about 140 lines: `packages/core/src/hub-channel.ts` (70), `apps/hub/src/adapters/channel.ts` (25),
  `apps/mctl/src/commands/hub.ts` (45). Tests about 250 lines. No new dependency. A prototype of it in a copy outside of
  the repository passed 86 of the 89 hub tests; the other three expect the old text of an answer or an artefact of the
  prototype (`design.md`, "What was tried").
- **Between versions:** an older `mctl` works with a newer hub, and is not protected: it does not look at the proof. A
  newer `mctl` does not believe an older hub (`design.md`, decision 3).
- **Time:** one small file is read per command. A command that meets a foreign program answers after about one second.
- **CI:** about 10 s more on Windows and 5 s on Linux, estimated. The tests use a program of the same account that takes
  the names; a second Windows user is tried once, in a temporary workflow as in B-114 (question 3).
- **Documents:** `README.md` (a state folder outside of the home), a dated note in ADR-0015, `CHANGELOG.md`, and the
  guides of `packages/core` and `apps/hub`.

## Questions for the owner

**Answered on 2026-12-29:** 1a, 2b, 3a. For 2: no hub was ever installed from `main`, so there is none to replace, and an
exception would be a door that has to be closed later.

1. **No hub of yours can start while the other program runs. Accept that?**
   - **a) Yes, and say it plainly (advice).** `mctl` says what happened and what to do: sign the other user out or
     restart. The same already holds for the port.
   - b) Names that nobody can work out, new at each start. Then a hub starts all the same. But an older `mctl` no longer
     finds a newer hub, so a rollback leaves a hub that the older version cannot stop, and the lock of B-104 has to be
     built again. An M item, hard to take back.
2. **The hubs that you installed from `main` have no proof. What does the new `mctl` do with one?**
   - **a) It shows it and stops it, and asks it for nothing secret (advice).** The install that brings this change then
     replaces the old hub by itself. The rule is narrow (`design.md`, decision 3) and is deleted after the first release
     with a hub.
   - b) No exception. At that one install the old hub stays, and you end it once by hand: `mctl rollback`,
     `mctl hub stop`, and the install again. 15 lines less, and nothing to delete later.
3. **A test with a second Windows user in every run of CI?**
   - **a) No: once, in a temporary workflow, when this is built (advice).** What needs the second user is how Windows
     guards files and pipes, which our code cannot break. What our code does with a program that has the names is
     tested in every run, with a program of the same account.
   - b) Yes, for good: two users are made in every Windows run, about 30 to 60 s each time (estimated from B-114's
     workflow).
