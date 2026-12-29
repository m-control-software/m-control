# Design

The owner's answers of 2026-12-29 are in here: no hub starts while somebody else has the names, **no exception for a hub
without a proof**, and one trial with a second Windows user. What the building changed is in
[What was found while building](#what-was-found-while-building).

## Summary

- **The advice of the item is right, and a plain proof is enough.** The hub writes a random text into `hub.json` and
  sends it with every answer. The other user can neither read that file nor reach a hub that runs, and `mctl` never
  sends the proof, so there is no way to learn it. A question with a signed answer buys nothing more here.
- **For a program that answers, it closes all three effects:** it is not reported as the hub, gets no question for a
  secret, and `stop` ends nothing that it names.
- **It does not let a hub start** while the other program has the names. Only names that cannot be worked out would,
  and they break older versions. `mctl` says what happened and what to do.
- **Linux has a smaller version of the same hole,** found here: with the record of a killed hub whose process id was
  given out again, another user could make `mctl hub stop` end that process. It is closed too.
- **One rest on Windows:** a program that says nothing, after a hub was killed and its process id was given out again,
  still looks like a hub that hangs. `stop`, an install and a rollback can then end the process with that id. Decision 6
  has all of it. Closing it with a PowerShell start was left out.

Much of this was tried on Linux, with small programs and with a prototype in a copy outside of the repository: see
[What was tried](#what-was-tried). What is said about Windows comes from #49 or is reasoning, and the table says which.

## Context

A hub holds three names, made from the path of its state folder (B-104):

| Name | Windows | Linux |
|------|---------|-------|
| The channel, for commands | A named pipe | The file `hub.sock` in the state folder, mode 600 |
| The lock: one hub per folder | A named pipe | A socket name without a file |
| `process-<id>`: this process is the hub | A named pipe | A socket name without a file |

A pipe and a socket name without a file belong to whoever takes them first. While the hub has them, nobody else can
(tried in #49 and here). While no hub runs, anybody can. On Linux the channel is safe, because it is a file in a folder
of the user.

**Against whom.** Another user of the same computer who is no administrator. Not a process of the same user and not an
administrator: both can read every file here (B-114, decision 1).

## Decisions

### 1. The proof: a random text in `hub.json`, sent with every answer

- At each start the hub makes 32 random bytes and writes them into its record, as `proof`, before it listens on the
  channel. The record has mode 600 on Linux, and on Windows the rights of the state folder.
- Every answer on the channel carries it: a status, the answer to `stop`, a credential, a code, and a refusal.
- `mctl` counts an answer only when its proof is the one in the record. It reads the record just before each question: a
  hub that stops takes its record away after the answer, and one that has just started has the right one at the next.
- `mctl` never sends the proof, prints it or passes it on: the function in `core` that asks takes it out of the answer.
  The hub puts it into no log and no answer of the HTTP API.

**The advice, attacked.**

| Question | Answer |
|----------|--------|
| Who can read `hub.json` in the default folder? | Only the user, administrators and the system. Linux: tried here, another user gets `EACCES` for the file and for `hub.sock`, and can add no file. Windows: tried in #49 for the same folder |
| And in a folder set by `M_CONTROL_STATE_DIR`? | Linux: the file is 600 anywhere. Windows: the file has the rights of that folder, and a new folder outside of the home often lets every user write. Then the other user can write a record of their own, and no proof helps. This is already true for `devices.json` (#49). It goes into the README, and nothing checks it: Node cannot read those rights without starting another program |
| When is there no record? | After a clean stop, and before the first start. Then nothing that answers is believed |
| A hub that starts? | It writes the record before it listens, so an answer never comes before its record. Today the record is written before the hub knows that the channel is free. That changes: only the hub that gets the channel leaves a record |
| A hub that was killed? | Its record stays, with a proof that no living program knows. Whoever takes the names then cannot give it |
| Can the foreign program get the proof? | Only from the file, or from an answer of the real hub. It can read neither: while the real hub runs, it cannot connect (tried). `mctl` never sends it |
| Can it replay one from an earlier run? | It never saw one, for the same reasons |
| A race between reading the record and connecting? | It cannot be used: at no moment does the other program know a proof. A race can only make `mctl` doubt a real hub that starts or ends right then. So `mctl` asks again for up to a second before it says "another program". In the prototype, 1180 runs of `status` next to 30 starts and stops gave no false report |
| Somebody deletes `hub.json` while the hub runs? | The hub writes it again before its next answer (tried). Without that, a real hub could not prove itself and nobody could stop it on Windows |

**A plain proof, or a question with a signed answer?**

| | **A plain proof (chosen)** | HMAC over a random question, key in the file | A signature, public key in the file |
|---|---|---|---|
| Stops a program that has only the names | Yes | Yes | Yes |
| Stops somebody who can read the file | No | No: they have the key | Yes |
| Stops somebody who can write the file | No | No | No |
| Who can listen to an answer | Nobody but the user | The same | The same |
| A secret in a file | One that opens nothing, new at each start | The same | None |
| Code | About 10 lines | About 25, and a new field in the question | About 35, and a new field in the question |

A challenge protects a secret that travels where somebody can listen. Here nobody can: the only way to see an answer of
the real hub is to be the user. So HMAC buys nothing. A signature would help against somebody who can read the file
and not write it, and no such case is known: the default folder lets nobody else read, and a folder elsewhere on Windows
usually lets them write as well. A later change can add a signature next to the proof without breaking anybody.

**Who has a pipe, asked from Windows?** Node has no call for it: nothing in `net` or `fs` gives the process or the user
of the server of a pipe, and Node 24 has no built-in way to call a system function (`node:ffi` is not there, tried). A
native module is a new dependency with an install script. PowerShell can ask, but needs half a second to two seconds to
start, which is no option for each command.

### 2. The alternatives

| | Stops | Does not stop | Between versions | Lines |
|---|---|---|---|---|
| **The proof in `hub.json` (chosen)** | A foreign program reported as the hub; secrets asked from it; `stop` ending what it names | A hub cannot start while the names are taken | Works with every older version | 140 |
| Pipe names that are new at each start, kept in `hub.json` | All of the above, and the hub starts anyway | Nothing in this list | **Breaks:** an older `mctl` cannot find or stop a newer hub, so a rollback leaves one behind. The lock needs a new design, because a name that is new each time locks nothing | 300 or more, an M item |
| A key file that outlives a hub, and names made from it | The same as new names, but only until the names were seen once: every user can list the pipes and socket names while the hub runs (tried on Linux here, on Windows in #49) | A program that noted the names while the hub ran | Breaks in the same way | 200 |
| Only: `stop` ends no process that is not in the record | `stop` ending a process that the program names | The program is reported as the hub, and gets the questions for secrets | Works | 10 |
| Document it, and do nothing | Nothing | Everything | — | 0 |

The fourth row is a part of the chosen one.

### 3. Between versions

No version with a hub was released (v0.4.0 has none), and none was installed from `main`. So a hub without a proof can
only come from an older checkout.

| | What happens |
|---|---|
| Older `mctl`, newer hub | As today. The older `mctl` ignores the new field, and is not protected. Tried: `status`, `start`, `stop` |
| Newer `mctl`, older hub | It is not believed. The message says that it can be such a hub, and how to end it by hand |
| The install that brings this change | As with no hub. If an older one runs all the same, it goes on, and the message is the one of the row above |
| A rollback to a version without the proof | The older `mctl` stops the newer hub and starts its own, as today |
| Forward again | As the row before the last one: a hub that was started after that rollback has to be ended by hand, or with `mctl hub stop` before going forward |
| A rollback to v0.4.0, which has no hub | `launch.js` asks the `mctl` of the version that is left to stop its hub. That one has the proof |
| `launch.js` | Not changed. It talks to no hub itself |

**A hub from before the proof** is not believed, whatever its record says. The advice was an exception for it; the owner
decided against one, because nobody has such a hub installed, and because the exception would be a door that has to be
closed again. So nothing gets by without a proof: not with an old record, not with none, and not with an empty proof on
both sides.

What is left is the message. An older hub looks the same as a program that does not know about the proof, so `mctl` may
not say as if it were certain that another user is behind it: see decision 4.

### 4. What the user sees

One text for `status`, `start` and `stop`, on standard error, with exit code 1:

```
Another program has taken the place of your hub. It is not your hub: it could not prove that it is.
mctl has told it nothing and has ended nothing.
No hub of yours runs, and none can start while that program runs.
Most likely another user of this computer has started it. Sign that user out, or restart the computer.
Then run: mctl hub start
(The state folder is <path>.)
```

- `start` adds: `Nothing was started.`
- **An install and a rollback** print the same text, and then: `So there was no hub to replace. The switch is done.`
  The switch counts as done and gives no warning, because no hub of the user ran: one that runs keeps the names. So this
  is the case "no hub runs" of B-116, in which nothing is started either. When it can also be a hub of the user, the last
  line is `No hub was replaced. The switch is done.`
- **When it can also be a hub of the user,** the text names both. This is so when the answer has no proof, when the record
  has none, and when somebody says nothing and the system does not show whose it is:

  ```
  A program has the place of your hub, and it could not prove that it is your hub.
  mctl has told it nothing and has ended nothing. While it runs, no other hub can start.
  It is one of these:
  - A hub of yours from before this version of m-control. That would be process 123. If this is a node
    process with apps/hub in its command line, end it yourself: taskkill /F /PID 123
  - A program of another user of this computer. Sign that user out, or restart the computer.
  Then run: mctl hub start
  ```

  The process comes only from the record of the state folder, never from the answer, and only when a process with that
  id exists. With a record that has a proof, or with none, no process is named: the record is then not the one of an
  older hub.
- A foreign program is told apart from a hub of the user that hangs in this way:

  | What `mctl` finds | What it says |
  |---|---|
  | An answer without the right proof, for a second. On Linux the system says that no process of this user has the lock | The text above |
  | The same, and on Linux a process of this user has the lock, or it is Windows | That it can be a hub of the user that cannot write its record |
  | Linux: somebody has the lock, nobody answers, and the system says that no process of this user has it | The text above |
  | Windows: somebody has the names and says nothing, and there is no record, or no process with the id of the record exists | The text that names both: a hub that froze before its record looks the same |
  | Somebody has the names and says nothing, and the process of the record exists | As today: "A hub runs, but it does not answer", and `stop` ends it by the rule of decision 6 |

**No hub can start then. Is that acceptable?** Yes, as the advice: the other user can do the same with the port today,
and the hub then says that the port is taken (B-114). It is a nuisance and not a loss: nothing is read and nothing is
ended. It ends when the other program ends. It is question 1 of the proposal, because the owner notices it.

### 5. The lock and the name of the process

Both can be taken like the channel. With this change, that gives the other user only this: **no hub starts,** and `mctl`
says so with the text of decision 4. The lock never gave anything else. The name of a process was the proof that `stop`
needed to end a process by force, and decision 6 takes that role away from it where the system knows better.

The lock of an install (`launch.js`) is a name of the same kind. Whoever takes it gets "Another install is running" for
every install and rollback of the user, and nothing else. It is not changed: every version shares that file.

### 6. Which process `stop` ends by force

Today `stop` ends the process that the answer names, or else the one in the record, when the name `process-<id>` is
taken. A foreign program can give the answer and take the name (#49).

| | From now on |
|---|---|
| Which process id | **Only the one in the record,** which the other user cannot write. Never one from an answer without the proof |
| Linux | Only when Linux itself says that this process holds the lock. It says that only about processes of the user, so another user's lock proves nothing. The name `process-<id>` is no longer asked. A hub without a record is still found this way, as today |
| Windows | Only when the name `process-<id>` is taken, as today |
| A hub that hangs | Its record is there and names it, so it is ended as today |
| No record, on Windows | Nothing is ended, and the message says so, as today |

**The rest on Windows.** A hub was killed, its record stayed, and Windows gave its process id to another process of the
user. The other user has two of the three names, that of this process and either the channel or the lock, and says
nothing. Then:

- `mctl hub stop` ends that process by force;
- **so does an install or a rollback,** without a question: `start --after-switch` takes it for a hub that hangs, ends it
  and starts the hub of the new version, which fails while the names are taken;
- `status` and `start` end nothing, but say that a hub runs and that `mctl hub stop` ends it;
- each command judges anew: a program that answered one of them, and was reported, can be silent for the next.

The other user cannot choose the process, and cannot see from the record which id it has. They can see the processes of
the computer, and take the names of many. To close it, `mctl` would have to ask Windows when the process started and compare
that with the record, which needs a PowerShell start: about 30 lines, and a hidden PowerShell is what #48 did not
want. Left out. An idea for later: the hub works in a folder of its own, and Windows lets nobody remove the working
folder of a process that lives. On Linux the same case worked before this change (tried here) and is closed by the row
above.

A hub that answers is told to stop only after it has proven itself. A program that says nothing can still get the
command `stop`, which has nothing in it.

### 7. The port, and what B-105 has to call

The port can be taken while no hub runs, as B-114 wrote down. The proof says nothing about a port by itself. But a
hub that has proven itself names the port on which it listens, and nobody else can listen there at that moment.

For `mctl hub open`, B-105 has to:

1. ask for the code with the function of `core` that asks for a secret. After this change it gives a code only from a
   hub that has proven itself in the same command, and it asks no other program;
2. build the address from the `port` **in that answer**, and never from the default port, from `M_CONTROL_HUB_PORT` or
   from a status;
3. open no browser for anything else: for a foreign program print the text of decision 4, and for a hub from before
   the proof the other text there. Both are one function in `apps/mctl/src/commands/hub.ts`.

A bookmark of the dashboard that is opened while the hub is down still reaches whoever has the port. That is the note in
the README from B-114, and not a part of this.

### 8. Linux

- The channel is a file with mode 600 in a folder where nobody else can make a file (tried): it cannot be taken.
- The lock and the name of the process can be taken by any user (tried). The effects are in decisions 4 and 6: a
  clear message, and nothing ended.
- The proof is used on Linux too. It costs nothing, and it also covers a state folder that others can write to in part.

### 9. Tests

| What | Where |
|------|-------|
| A program **of the same account** that takes the names and answers without a proof, with a made-up one, as an old hub with another process id, or not at all: `status`, `start`, `stop`, an install and a rollback, and a process that it names is alive afterwards | Integration tests, Windows and Linux, in every run. Once a program has a name, `mctl` cannot see whose it is, so the same account shows everything that `mctl` does |
| The proof is in the record and in every answer, also a refusal, and in no log, no HTTP answer and no output | The same |
| The questions for a credential and a code never reach such a program | The same |
| A hub that starts and stops while `status` is asked many times is never called foreign | The same |
| A hub from before the proof: not believed, not ended, and the message says what it can be | The same, with a small program that behaves as the old hub does |
| An older `mctl` and a newer hub | The same, with the questions that an older one sends |
| Another user cannot read the record and cannot reach a running hub | **Needs a second user.** Tried in #49 on Windows and here on Linux. It is a fact about the system, not about our code |
| The whole case of #49 again, with the change | **Once, on a Windows runner,** in a temporary workflow as in B-114 (commits `be03fbb` and `af5dd83` of #49), removed on the same branch. "Done when" asks for it |

**A permanent test with a second Windows user is not worth its seconds.** It would make two users in every run, about
30 to 60 s, to show again that Windows guards a file and a pipe. The part that our code can break is in the first rows.
The owner agreed (question 3 of the proposal).

No new test waits for the 10 seconds of a forced stop: a foreign program is known after one second.

## "Done when", read exactly

- *"is never reported as the hub"*: decisions 1 and 4, for every program that answers. The rest on Windows of decision 6
  is reported as "a hub runs, but it does not answer".
- *"gets no question for a secret"*: `mctl` asks for a secret only after the hub has proven itself in the same command.
  If that hub ends in the next instant and another program takes the name, the question can still reach it. It has
  nothing in it, and the answer is thrown away. Closing that as well would need a question and an answer on one
  connection, which is a change of the protocol for no gain.
- *"`stop` ends nothing that it names"*: decision 6, with the rest on Windows that is named there.
- *"an older `mctl` can still stop a newer hub"*: decision 3.

## What was tried

On Linux, Node 24.24, in a throwaway home with two user ids that have no account, with the bundles of this branch and
small programs outside of the repository. The prototype is a patched copy of the repository, also outside of it. Nothing
of it is in this change.

| Tried | Result |
|-------|--------|
| Another user while the hub runs | Cannot read `hub.json`, `devices.json` or `hub.sock`, cannot add a file, cannot connect, cannot take the lock. Can list the names |
| Another user takes the lock while no hub runs (today's code) | `status` and `start`: "A hub runs, but it cannot be reached". `stop`: "not certain which process it is". No hub starts |
| The same, with the record of a killed hub whose id is now another process of the user, and the name of that process taken (today's code) | **`mctl hub stop` ended that process.** New, and closed by decision 6 |
| A program of the same account with all three names, as a model of Windows (today's code) | As in #49: reported as the hub, `start` says that it runs already, `stop` ended the process that it named |
| The prototype against that program: no record, the record of a killed new hub, the record of a killed old hub with another id, the channel alone | The text of decision 4 each time, exit code 1, after about one second. The process that it named lived on. It was asked `status` only, never `stop` |
| The prototype, new and old `mctl` with new and old hub | All four pairs work as in decision 3 |
| The prototype, 30 starts and stops next to 1180 runs of `status` | No false report |
| The prototype, `hub.json` deleted while the hub runs | Written again before the next answer, and `status` shows the hub |
| The prototype under the hub tests of the repository | 86 of 89 pass. One expects the old text of a refusal. Two expect a word that the prototype printed differently by mistake |
| The prototype asked for a secret, as written first | The program with the names got the question. So decision 7, point 1: `status` first |
| `node:ffi` in Node 24 | Not there |

**Not tried, only reasoned or read:**

- everything about the change on Windows. What Windows guards today is from #49;
- that Node on Windows says for the id of a process of another user that it exists, and for an id that is not in use
  that it does not. The code relies on this already to wait for the end of a hub;
- the time of a PowerShell start (B-108 measured 0.4 s for a hidden one);
- the rights of a new folder outside of the home on Windows;
- the estimates of lines and of seconds in CI.

## What was found while building

- **The hub writes its record again until a clean stop has removed it,** also while it stops: until then it answers, and
  somebody asks whether it has ended.
- **`stop` asks `status` first,** within the same 10 seconds. A hub that hangs still gets the command.
- **After an answer without the proof, silence is no sign of a hub that hangs.** Without this rule, a program on Windows
  could answer once, say nothing at the last attempt, and be treated as a hub of the user.
- **The last attempt in doubt gets at least a quarter of a second.** With what was left of the second, sometimes a
  millisecond, any program looked silent.
- **On Windows, silence without a usable record names both cases:** a hub that froze between the lock and its record looks
  the same as a program of somebody else. Before this change the message there was that a hub runs.
- **A hub that cannot write its record again,** because its disk is full or its folder read-only, cannot prove itself. On
  Linux the holder of the lock is a process of the user then, so the text says that it is most likely the own hub, what
  to do, and which process it is. `stop` leaves it alone: the folder is quickly repaired, and `kill` ends it cleanly.
  Windows does not show it, so there the text names both cases, and is never certain that it is no hub of the user. The
  hub logs `record-not-written` once.
- **A hub that root has started in the folder of the user** refuses the connection with `EACCES`, and nobody else can
  have made that channel. The text says so, and that it has to be ended as administrator.
- **An older hub that hangs** is ended by `stop` as before: its record names it, and it gives no answer to be believed.
- Tried by hand on Linux: 46 starts and stops next to 1476 runs of `status`, with ten busy processes on two cores and the
  record deleted every 0.7 s, without one false report. The four pairs of an older and a newer `mctl` and hub. Two user
  ids, one with the lock and the name of a process of the other: reported, and that process lived on.

**With two users on a Windows runner** (Actions run 52605978704, the workflow is gone again):

| Tried | Result |
|-------|--------|
| The hub runs, another user knocks | Cannot connect, add a pipe of the same name, or read `hub.json`. It can list the names |
| No hub runs, the other user has the names and answers: without a proof, with a made-up one, with and without a record of a killed hub, with an older record whose process is one of the user | `status`, `start` and `stop` exit with 1 and say that a program has the place of the hub. It got only `status`, no question for a secret. The process that it named lived on |
| The same, and it lets nobody write, or says nothing | The same. The text names a hub that hangs as the other case |
| It ends | `start` works at once |
| An older `mctl` and this hub | `status` and `stop` work |
| This `mctl` and an older hub | Not believed and not ended, and the message names its process |
| The rest of decision 6: a record whose id now belongs to a process of the user, and the other user has the names and says nothing | **`stop` ended that process,** as written there. The other user cannot choose which |

## Documents

- `README.md`: a state folder outside of the home is only as private as its place, next to the note about the port.
- ADR-0015 gets a dated note, as for B-104 and B-114: `mctl` believes a hub only by the proof in its record.
- `CHANGELOG.md`; `packages/core/AGENTS.md` and `apps/hub/AGENTS.md`: the proof is never printed or logged.
- No new ADR: this keeps the channel of B-104 and adds a field. Names that are new at each start would need one.

## Risks / Trade-offs

- **A real hub is called foreign.** This is worse than the hole, because nobody could stop that hub on Windows. → The
  record is written before the hub listens and written again when it is gone, `mctl` reads it before each question, and it
  asks again for a second. A test starts and stops a hub while `status` is asked.
- **An older hub cannot be ended with the newer `mctl`.** → Only a developer can have one. The message names the process
  and the command.
- **The rest on Windows** of decision 6. → Named in the specs, the README and the pull request. It needs a killed hub, its
  id given out again and a silent program with two names, and then `stop`, an install or a rollback. It ends one process
  that nobody can choose.
- **A state folder that others can write to.** → The README. Nothing in this design can help there.
- **An older `mctl` is not protected.** → It never was. After the install it is not the one that runs.
