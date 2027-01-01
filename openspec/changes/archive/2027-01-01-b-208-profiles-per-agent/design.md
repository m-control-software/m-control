# Design

## The gist

- **Today a second config folder is invisible.** The hub reads one folder of Claude Code, chosen by the terminal that
  started it. Sessions of another folder are missing, and nothing says so.
- **After this, the user config names the folders,** in a section `agents`, each with a label if wanted. The hub
  reads it at its start. **Whoever has one folder, no such section and a config that can be read notices nothing:** the
  same tiles, the same ids.
- **One folder is one profile with one source:** its own timer, limit and state. On Windows all of them share the
  one PowerShell.
- **The label is the user's own word,** and it is content, as a title is. It is in the line of the title, on every
  tile: "work · Fix the sync". That line is empty today unless the user named the session.
- **A path and a label are in the config.** The label is on a tile too. Neither is in a log, a notice, the audit or
  `mctl doctor`.
- **The id of a session follows from the folder, never from the label.** A new label changes no id.
- **A config that cannot be used does not stop the hub.** It reads the one folder of before and says so on the page.
- **The contract grows by one field and one kind of notice. The config grows by one optional section.** Nothing is
  stored, and nobody has to migrate anything.
- **It is a small M,** built after B-203 and B-217. [What these two change here](#12-after-b-203-and-b-217) is little.
- **[The one question](#the-question-for-the-owner) is answered: A.** The word is in the line of the title, on every
  tile.

For five minutes: this, the question, the choices and the risks. The delta specs have the details.

## The question for the owner

**Answered on 2027-01-01 (O-23): A.** The question as it was asked:

You give each of your Claude folders a word in the config, such as `work`. **Where does a tile say that word?**

- **A (advice): in the line of the title, on every tile.** "work · Fix the sync", and only "work" for a session that
  you gave no name; that line is empty today for such a session. A long title is cut sooner.
- **B: in the small first line, after the agent.** "Claude · work · Terminal". Only a large tile has that line. With
  more than 8 sessions no tile says which folder it is from.
- **C: in front of the project, on every tile.** "work · shop". It is the largest text, so you see it first. A long
  name of a project is cut sooner.

Each can be changed into another one later: nothing is stored.

**Good to know, and no question:** every screen of this computer that is signed in shows the word, also one that other
people can see. Choose one that may stand there.

## Choices taken

The first four were questions. Each can be undone without breaking a config, so none has to be answered first.

| # | Taken | Instead of | Why | Undoing it costs |
|---|---|---|---|---|
| 1 | `.claude` in the home folder is always read, also when the list does not name it | Only what the list names | Nobody can lose it by forgetting it, and a folder without sessions shows nothing | A new optional field that leaves it out. No config changes its meaning |
| 2 | The user writes the section by hand | A command of `mctl` | It would be the first one that changes a file with tokens, for five lines that are written once. `doctor` says what is wrong | Add the command, such as with B-202, whose `install` asks for a profile too |
| 3 | With a config that it cannot use, the hub runs and says so | Not starting | At logon nobody reads why, and a comma would take the whole board away | One condition |
| 4 | One item | Two: first the folders, then the label | See [the smaller first step](#11-the-smaller-first-step) | The tasks are in that order, so it can still be cut |
| 5 | The folders are in `~/.m-control/config.json` | The store of the hub; a shared setting (B-217); the environment; found by itself | [Decision 1](#1-where-the-folders-are-named) | A second place that is read |
| 6 | The section is `agents.<agent>.profiles`, a list of `{ label, dir }` | `tools.*`; an object with names as keys | `tools` is for tools, and a tool sees only its own keys. A list has an order for the log and needs no second name | A new `configVersion` |
| 7 | A profile is named in an id by its folder | By its label; by a name that the user gives; by its place in the list | [Decision 4](#4-what-names-a-profile-and-the-ids) | Every id changes once |
| 8 | The label is content | Going with the status, as the project does | A label can be the name of a client | One word in a list |
| 9 | Once the config names profiles, `CLAUDE_CONFIG_DIR` does not count | The variable adds a folder; the variable wins | It is Claude Code's variable, and the hub has it by accident of its terminal. `doctor` warns when it names a folder that is not in the list | One line |
| 10 | A list with one wrong entry does not count, and the lists of other agents do | Skipping the wrong entry; all lists together | With the same folder twice nobody can say which entry is the wrong one. An older version must not drop the profiles of Claude Code for the list of an agent that it does not know | One condition |
| 11 | On Windows a `dir` begins with the letter of a drive | Any path that Node calls absolute; a path on another computer as a case of its own | Node calls `/d/agents/work` absolute, and it means another folder on each drive (tried). A path on another computer is not read anyway | One condition |
| 12 | `doctor` names a profile by the number of its entry | Label and path, as it shows the tools roots | Its output gets pasted. The user has both in the config | Two words |
| 13 | The config is read at the start of the hub | Watching the file | B-114, decision 10. A watcher of a file that an editor replaces is its own item | Add the watcher |
| 14 | No reading of who is signed in | A label from the account | That is in files with credentials, and it is a mail address | — |
| 15 | Two paths that lead to one folder are two profiles, and `doctor` warns | Resolving links at the start | The folder may not exist yet, and a look at the disk at the start can hang | Resolve, once somebody needs it |
| 16 | A notice `config-not-used` | Only a line in the log | Without it a profile is missing and nothing says so, which is the fault that this item mends. The contract gets a new version anyway | Take the kind out: a new version |

**Not in it, because nothing needs it:** a limit for the number of profiles; a limit for the length of a label, which
is cut as every name is; a rule that two labels differ.

## What was checked, and how

- **Read:** in the code of `main` at e9e1980, or on the branches of B-203 (#86) and B-217 (#85).
- **Tried here:** on Linux, with throwaway tests against the real code. They are not on the branch. The rules of
  Windows for a path are those of `path.win32`, which Node has on Linux too.

| Claim | How it is known |
|---|---|
| `profile` is a field of a source and a part of the id of a session, and is `default` today | **Read:** `packages/agents/src/sources.ts`, `identity.ts`, `claude-registry.ts` |
| `Sources` refuses two sources with the same agent and profile, and takes any number with different ones | **Read:** `refuseTwoOfOne()`, and tried here |
| The contract of a session has no field for a profile | **Read:** `packages/contracts/src/session.ts` |
| The hub reads no config file today. It gets the environment and the home folder | **Read:** `apps/hub/src/hub.ts`, `reading.ts` |
| `mctl` accepts a config with a top-level section that it does not know, and hands it on | **Tried here:** `loadConfig()` gave `agents` back |
| With a project config, that section is dropped: the merge copies five keys. In the home folder, the user config is its own project config, so the section is dropped there too | **Tried here.** So the hub needs the user config alone, which core cannot load by itself today |
| The checks of one file refuse all of it for a wrong `paths` or `runtimes` | **Tried here.** So the hub must not use those checks, or a mistake for a tool takes the profiles away |
| No command of `mctl` and no installer writes a config that is there. `saveConfig()` of core is called by nobody | **Read:** every use of it in the repo |
| `/d/agents/work` and `\agents\work` are absolute for Node on Windows, and mean another folder on each drive | **Tried here** |
| `\\?\D:\x` is taken for a path on another computer today | **Tried here:** `configDirOf()` |
| A device without `content` gets the label as `null` once the field is in `SESSION_CONTENT`, and so does a device elsewhere unless the session is `full`, which none is | **Tried here:** `viewOf()`, with every place, scope and sensitivity |
| A second question to the helper while one is open gets no answer at all | **Tried here:** the real `StartTimes` with a made-up program. With one source that never happens; with two it would mark tiles "Probably …" at random |
| While PowerShell starts, a question is let go at once, so a first session does not wait for it | **Tried here.** A plain line in front of the helper would lose that |
| Listing a folder once a second costs about 0.18 s of CPU an hour, missing or empty | **Tried here:** 3,600 listings, two cores |
| The agent and the place are on a large tile only, in a text of the page that is never cut | **Read:** `apps/dashboard/src/tile/words.ts`, `tile.ts` |
| The line of the title is on every tile, loses its end by its style, and is shown in full at the mouse and the focus | **Read:** `tile.ts`, `tile.css`, `tip.ts` |
| A session has a title only when the user gave it its name | **Read:** `claude-file.ts`, and the spec `claude-sessions`. B-203 asks the owner about titles from the log and has none so far |
| B-114 decided: what names a path of this machine is config, and the hub reads it and never writes it | **Read:** its archived design, decision 10 |
| Shared settings go to every device with `status` | **Read:** B-217, `TOPICS` |
| B-203 reads the log of a session below the config folder of its source | **Read:** its design, choice 5 |
| A real Windows does with these paths what `path.win32` says | **Not checked.** [The list](#true-about-windows-and-not-checked-here) |

## Goals / Non-Goals

**Goals:** "Done when" of the item: two profiles of one agent show as separate, labelled sessions. Whoever has one
folder notices nothing.

**Non-Goals:** hooks (B-202); a reader of another agent; a sensitivity for each profile; a command that writes the
config; a page that lists the profiles; grouping by profile (B-212); the label in the lane; any change of
`agent-status`; a change of the config while the hub runs.

## Decisions

### 1. Where the folders are named

| Place | Why not |
|---|---|
| **The user config (taken)** | |
| The environment of the hub | The hub is started from any terminal, and at logon from none. That is today's fault |
| A shared setting (B-217) | It goes to every screen with `status`, also to one elsewhere later. A path has the name of the user in it. A page that takes a path is also a way to make the hub read any folder |
| The store of the hub | Something has to write it: a route or a command. The installed hub and the one of a checkout have two stores, and one set of folders |
| Found by itself | Nothing says what a config folder is: it can have any name, anywhere. The environment of a running `claude` would say it, and holds credentials |

- **The hub reads the user config alone,** never a project config: it has no folder that it runs in. Core gets one
  function for that, which checks that the file is a JSON object with `configVersion` 1 and nothing else of it. It is
  the first time that the hub reads the file; B-114 has allowed it.
- **`mctl run` and `mctl list` do not look at the section.** A mistake in it stops no tool.
- **What the section means to an agent** is in `packages/agents`, next to its reader, and not in core. Core knows no
  agent, as it knows no tool.

```json
{
  "configVersion": 1,
  "tools": {},
  "agents": {
    "claude": {
      "profiles": [
        { "label": "private" },
        { "label": "work", "dir": "D:/agents/claude-work" }
      ]
    }
  }
}
```

The first entry has no `dir`: it gives the usual folder a label. The rules of a list are in the delta spec `config`.

### 2. A wrong and a missing folder

| The hub finds | It does |
|---|---|
| No config file, or no `agents` | As today: one folder, from `CLAUDE_CONFIG_DIR` or the home folder. No notice |
| A folder that does not exist, also a drive that is not there yet | Nothing is read and nothing has failed. It is looked for again with every read. `doctor` warns |
| A folder that cannot be listed | That source has failed, with one line in the log. Its sessions get old. The others are read |
| A relative path, one without a drive or on another computer, a folder twice, a list that is none | No entry of that agent counts. It is read as today, and the notice says so |
| A file that is no JSON, has another `configVersion` or cannot be opened | As today, and the notice says so. Also for somebody who has no section `agents`: nobody can tell |
| A mistake in `paths` or `runtimes` | Nothing: the profiles count. `mctl` refuses the config, as today |
| A field that it does not know, such as `path` for `dir` | The entry counts without it, so that a newer config works. `doctor` warns |
| A list for an agent that it does not read yet, such as `codex` | It does not look at it. `doctor` warns, which finds a typing mistake in the name of the agent too |

**"Cannot be used" is always the same as "without a list":** one folder, by the rule of today, the variable too.

### 3. The label, and where a path may show

**The user gives the label,** in the config. m-control makes none up and reads none from an agent.

| | Label | Path of a folder |
|---|---|---|
| The config file | yes | yes |
| `mctl doctor` | never | never: the agent and the number of the entry |
| A tile, for a device on this machine with `content` | yes | never |
| A device without `content`, and a device elsewhere unless the session is `full` | `null` | never |
| The log, the audit, the answer of an action, a notice, an error | never | never |
| The id of a session | never | only inside a digest, with the id of the hub |
| The store, `devices.json` | never | never |
| A message that refuses a config | never: the agent, the number of the entry and the field | never |

- **Every real session is `local-only` today,** so no label leaves the machine whatever its scope. The rule is there
  for the day that one may.
- **A label is on every screen of this machine that is signed in and has `content`,** also on one that others can see.
  `QUICKSTART.md` says so: choose a word that may stand there.
- **The key of a profile is a digest of its path,** and somebody who guesses the path can check it. So it goes into the
  id of a session, where the id of the hub is mixed in, and nowhere else: no log, no answer.
- **The pictures and the demo** have invented labels only.

### 4. What names a profile, and the ids

A source has two things: a **key**, which goes into the id of its sessions, and the **label**, which is passed on.

| The profile | Its key |
|---|---|
| The one folder of a config without profiles, wherever it is | `default`, as today |
| `.claude` in the home folder, with profiles in the config | `default` |
| Any other folder | A digest of its absolute path, resolved by the rules of the system. On Windows in lower case |

| What the user does | The ids |
|---|---|
| Changes, gives or takes away a label | Stay |
| Adds or removes another profile, or changes the order of the list | Stay |
| Removes a profile | Its tiles are gone after the restart. The others stay |
| Names the folder by another path, such as through a junction or by a short name | Change, for that profile. Another case, `/` or a separator at the end is the same path |
| Writes his first list while he used `CLAUDE_CONFIG_DIR` for the hub | Change once, for that folder: it was `default`. Nothing stores an id before B-212 |

**Not taken:** the label as the key (a new word loses every spot that B-212 will store); a name of its own for each
profile (a second word to choose, for no gain); the place in the list (one new entry moves every id after it).

With a start time, a PID names a process on the whole machine, so two profiles can never claim one session. Only two
paths to one folder can ([choice 15](#choices-taken)).

### 5. The sources, and the one helper

- **`packages/agents` makes one source for each profile,** and all of them share one view of the processes. The hub
  hands all of them to the one `Sources`, which is built for that. In the log they are `claude` for the usual folder,
  and `claude-2` for the second entry of the list.
- **Each has the times of today:** a read a second, a limit of 5 s, fresh for 10 s.
- **The helper on Windows gets a line in front of it.** Today a second question while one is open gets nothing
  (tried). So the questions wait for each other, in their order. A read waits at most 2 s in all, for its turn and
  its answer, and goes on without start times after that, as today. Whoever gave up is not asked for any more, or a slow
  helper would get a longer line with every second. No answer can be taken for another question: one batch is open at a
  time, as before. **While the helper starts there is no line:** everybody goes on at once, as today, or each read of
  the first seconds would be 2 s late.
- **The files of the first look** wait for the helper in each source by itself, as today.
- **A stop** ends every source and the helper, and waits for nothing.

**Cost of three profiles, all day:**

| What | One profile | Three |
|---|---|---|
| Listings of a folder | 1 a second | 3 a second: about 0.4 s of CPU an hour more, measured here |
| Session files opened | One for each session that lives | The same. A session is in one folder |
| Questions to the helper | One for each session and read | The same, in up to three batches a second |
| Processes | One PowerShell | One |
| Messages to the page | By sessions | The same |

`node scripts/measure-sessions.mjs` gets a run with three folders, for the HANDOFF.

### 6. The label on the page

- **In the line of the title,** on every tile: the label, " · ", the title, and only the label without a title. It is
  one text, cut and shown in full as a title is today. No other line changes, and no width has to be measured anew.
- **While the hub does not answer,** a compact tile says in that line what the session was, as today.
- **The kitchen sink gets** a long label with a long title, and a label alone, on both kinds of tile.
- **One scene of the demo gets two labels,** so that `pnpm ui:shot` shows them.
- **The notice** gets its text: only one folder of each agent is read, and `mctl doctor` says why.

### 7. Hooks

B-202 installs hooks "per agent and per profile". A hook of Claude Code is an entry in `settings.json` of one config
folder.

| Ready after this item | Waits for B-202 |
|---|---|
| One function gives the profiles of an agent: key, label, folder. `mctl` may call it, as the hub does | `install`, `remove`, `status` for each of them |
| The key of a profile does not change with its label, so a hook that is installed once stays right | The hook says its key when it reports. It never looks anything up |
| | The rule for two sources of one profile, which B-201 left to B-202 |
| | The status "blocked by policy", for each profile |

### 8. Other agents

| For every agent | Only for Claude Code |
|---|---|
| The section, its rules and its messages | What `dir` means: the folder that `CLAUDE_CONFIG_DIR` names |
| The key, the label, the ids | `CLAUDE_CONFIG_DIR` counts while there are no profiles |
| The field of the contract, the tile, the notice | The folder `sessions` below it |
| `doctor` | |
| The shared view of the processes, and so the one helper | |

The item of each reader (B-204 to B-206) says what the usual folder and a `dir` are for its agent, and makes one
source for each profile. Until then nobody looks at a list for such an agent.

### 9. The contract and the config

| | What changes | Additive | Version | Who is affected |
|---|---|---|---|---|
| The config | An optional section `agents` | Yes | `configVersion` stays 1 | Nobody. An older `mctl` ignores it (tried). No tool sees it |
| A session in `hub-api` | A field `profile`, a text or `null`, and it is content | Yes | `CONTRACT_VERSION` + 1 | An open page loads itself again, once. A client that parses strictly needs the new number |
| A notice in `hub-api` | A kind `config-not-used` | Yes | The same step | The same |
| The local channel | One more field in the answer to `status` | Yes | — | An older `mctl` ignores it |
| The store, `devices.json` | Nothing | | | |

**After a rollback,** and with an older hub of a checkout: it does not read the config, so it shows one folder again, and
nothing says that the other is missing. The tiles of the usual folder keep their ids. The config stays as it is, and the
next newer version uses it again.

No ADR: nothing here is hard to reverse but choices 6 and 7, and both are additions to a contract that an ADR
already covers (ADR-0009 for the config, ADR-0015 for the hub). No migration: a config without the section means what
it meant.

### 10. The size, and the order

A small M: a field of the contract, a word in a line of a tile, the first read of the config by the hub, and a line in
front of the helper that only Windows can prove.

| | Shares with this item | If this item comes first |
|---|---|---|
| **B-217** (#85, built) | The version of the contract and its generated files; the samples | Whoever is second takes the next number and runs `pnpm contracts` again. Minutes |
| **B-203** (#86, a proposal) | The reader and how it is put together in `packages/agents` | B-203 builds on a source for each profile. It reads below the folder of its source, so its design holds. It has to merge `main` |

It does not have to wait for either. **After both is cheaper:** B-203 changes what one source reads, and this item
only makes more of them, so the second is written once over the final reader. B-217 is almost merged.

### 11. The smaller first step

Groups 1 and 2 of the tasks with the log and `doctor` would show both folders without a label, told apart by their
projects only. It changes no contract and no page. But the config, the sources and the helper are the larger part of the
work, so it saves little, and "Done when" asks for the label. It is worth it only when B-217 takes long to merge; the
orchestrator can cut there without asking anybody.

### 12. After B-203 and B-217

This was written before the two were merged. What they change here:

- **Each profile has its own logs too (B-203).** The reader looks for the end of a turn in the folder `projects`, next
  to `sessions`. Each profile looks only below its own folder, with its own memory of what it has read and its own
  limits for one read. A log of one profile never explains a session of another one.
- **The line of the log about such a log names its source,** as the line about a folder does. Its word
  `too-many-folders` comes once for each profile, because it is about one folder.
- **A session that starts in one profile and goes on in another** is a session of the second one, with another PID.
- **The contract has the number 8 since B-217,** so this is 9. The shared settings have nothing of a profile: a path and a
  label stay in the config ([decision 1](#1-where-the-folders-are-named)).
- **Listing `projects` is not in the numbers of decision 5.** It happens only for some seconds after a session did
  something, and a session is in one profile, so more profiles do not add to it.

### 13. Found while it was built

- **A question that comes while the helper owes an answer that nobody waits for any more goes on at once,** as it does
  today. So with one profile the line changes nothing at all. The line is for a question whose answer is still waited for.
- **The labels of the demo** are in the scene `day`, which every check looks at, and one more in `every-status` and in `long-names`: a
  label alone and a long one.
- **`mctl` depends on `packages/agents` now,** for `doctor`. Its bundle has grown from 87 to 135 kB, and no command loads zod for it.
- **Three profiles cost no more CPU than one** with the same sessions: `node scripts/measure-sessions.mjs --profiles` gave 24 s in an hour
  on two cores of Linux, and one folder 27 s, which is the noise of the measurement.

## True about Windows, and not checked here

| # | What | How it gets checked |
|---|---|---|
| W1 | Two spellings of one folder are one: `D:\x`, `d:/x`, `D:\x\` | A unit test with the Windows rules of `path`, which runs on Linux too |
| W2 | A short name (`PROGRA~1`) and a junction are other spellings that this does not see | Not solved. `doctor` compares what the paths lead to, and warns. A path with `\\?\` breaks the list: it has no drive at its start |
| W3 | Three profiles share one PowerShell, and each read gets its start times | `test/hub-sessions.int.test.ts`, which CI runs on Windows |
| W4 | The line in front of the helper keeps 2 s with a helper that is slow | A unit test with a made-up program and clock |
| W5 | The label on the Xeneon, in the font and the size of the strip | The owner, with `pnpm ui:shot` first |
| W6 | A drive that comes after the hub, such as one that is unlocked later: whatever error it gives until then, the folder is read once it is there | The owner, if he has one. An error is one line in the log, and the next read tries again |

## Steps for the owner on Windows

1. Write two entries into the config, as `QUICKSTART.md` shows. Run `mctl doctor`: both are listed, by their numbers.
2. Start the hub from a plain terminal. Start `claude` in each profile: two tiles, each with its label.
3. In the Task Manager: one `powershell.exe` below the hub.
4. Change a label, start the hub again: the same tiles, the new word.
5. Put a comma too many into the config and start the hub: the page says that the config was not used.

## Risks / Trade-offs

1. **A label that names a client is on a screen that others see.** → It is the user's word, the docs say where it
   shows, and it never leaves the machine or reaches a log or a report.
2. **A tile of a profile is missing and nothing on the page says so,** because of a typing mistake in a path. → A folder
   that is not there is no fault, so that a profile can be set up before it is used. `doctor` warns. The page cannot say
   it before the stream tells the state of every source, which B-201 asked for as an item.
3. **A folder on a disk that hangs holds one of Node's four file threads,** and each profile can hold one. Four of
   them stop every read of a file in the hub. → A path on another computer is refused. A mapped drive cannot be told
   from a local one; `doctor` cannot either. Known since B-109, and more likely with folders that the user names.
4. **Two paths to one folder show every session twice.** → `doctor` warns.
5. **The line in front of the helper is new code in the part that decides "Probably".** → One batch at a time stays
   the rule; the model test of the helper runs with three askers.
6. **The hub now reads a file with tokens.** → It takes one section of it, and nothing of the file or of an error
   about it reaches a log or a client: the rule of `apps/hub/AGENTS.md`, with a test that plants a marked text.
7. **A folder that comes later can bring files of dead sessions,** and the rule that the files of the first look wait
   for the start times is over by then. Without a helper yet, such a file can be a tile for some seconds if another
   program has its PID. → Left: it goes by itself, and waiting would make the first session of a new folder late.

## Documents

- `QUICKSTART.md`: the section, with an example for Windows and for Linux, and that the hub has to be started again.
- `AGENTS.md` → "Contracts": the section `agents` next to `tools.*`. `packages/agents/AGENTS.md`: the profiles, the
  key, the line in front of the helper. `apps/hub/AGENTS.md`: what the log may say of a profile; the new notice.
  `packages/core/AGENTS.md`: nothing of an agent is in core.
- `docs/ROADMAP.md` §3: `profile` of a session is its label. `REVIEW.md`: a label and a path in a log or an error.
- `CHANGELOG.md`. ADR-0015 gets a dated note: the hub reads the user config.
- For the orchestrator: "each with its own hooks" of the item is B-202's; the item is an M.
