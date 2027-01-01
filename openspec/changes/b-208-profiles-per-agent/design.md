# Design

## The gist

- **Today a second config folder is invisible.** The hub reads one folder of Claude Code, chosen by the terminal that
  started it. Sessions of another folder are missing, and nothing says so.
- **After this, the user config names the folders,** in a section `agents`, each with a label if wanted. The hub
  reads it at its start. **Whoever has one folder and no such section notices nothing:** the same tiles, the same ids.
- **One folder is one profile with one source:** its own timer, limit and state. On Windows all of them share the
  one PowerShell.
- **The label is the user's own word,** and it is content, as a title is. It is on the first line of a large tile:
  "Claude · work · Terminal". A path is in the config, in the user's own terminal, and nowhere else.
- **The id of a session follows from the folder, never from the label.** A new label changes no id.
- **A config that cannot be used does not stop the hub.** It reads the usual folder and says so on the page.
- **The contract grows by one field and one kind of notice. The config grows by one optional section.** Nothing is
  stored, and nobody has to migrate anything.
- **It is an M.** Nothing stops it. It is best built after B-203 and B-217, and does not need them.
- **[Five questions](#questions-for-the-owner) are for the owner.** The advice is A each time, and the specs and the
  tasks assume it.

For ten minutes: this, the questions, the choices and the risks. The delta specs have the details.

## Questions for the owner

Answer as "1A 2A 3A 4A 5A". The advice is A each time.

1. **Where does a tile say its profile?**
   - **A (advice): on the first line of a large tile,** after the agent: "Claude · work · Terminal". A compact tile
     has no such line, so with more than eight sessions on the strip you do not see the profile. A screen reader is
     told it on every tile.
   - **B: also on a compact tile,** in front of the title: "work · …". The title gets shorter, and a compact tile
     says more than its spec allows today. About half a day more, and one more round of `pnpm look`.
   - **C: in front of the project, on every tile:** "work · shop". The project is what you look for first, and it
     would be cut sooner.
2. **The usual folder (`.claude` in your home folder), once the config names folders:**
   - **A (advice): it is always read.** You name only the other folders, and you cannot forget the usual one. You
     cannot leave it out either. Hard to change later: a config would mean something else.
   - **B: only what the list names is read.** You can leave the usual folder out. Whoever forgets to name it loses
     its sessions without a word.
3. **How do the folders get into the config?**
   - **A (advice): you write them by hand,** five lines of JSON. `QUICKSTART.md` shows them, and `mctl doctor` says
     what is wrong. On Windows a path can be written with `/`.
   - **B: a command of `mctl` writes them, in this item.** It would be the first command that changes a config that
     you edit by hand and that holds tokens. About a day more, and a change of the spec `cli`.
   - **C: by hand now, and the command as an item of its own,** when B-202 brings `mctl hub hooks install`, which
     asks for a profile too.
4. **The hub finds a config that it cannot use,** such as a comma too many or a relative path.
   - **A (advice): it starts, reads the usual folder alone, and the page says so** until it is mended. A mistake in
     the part of a tool does not take your board away at logon.
   - **B: it does not start,** and says why, as for a wrong `M_CONTROL_START_TIMES`. Nothing is half right. At logon
     nobody reads that message, and the screen shows a page without a hub.
5. **One item or two?**
   - **A (advice): one M,** built after B-203 and B-217 are merged.
   - **B: two.** First the folders: the config, the sources, `doctor`, no label. It changes no contract and no page,
     so it can go before B-217, and you see both profiles sooner, told apart by their projects only. Then the label.
     Two rounds of review instead of one, and "Done when" is met only by the second.

## Choices taken beside the questions

| # | Taken | Instead of | Why | Undoing it costs |
|---|---|---|---|---|
| 1 | The folders are in `~/.m-control/config.json` | The store of the hub; a shared setting (B-217); the environment; found by itself | [Decision 1](#1-where-the-folders-are-named) | A second place that is read |
| 2 | The section is `agents.<agent>.profiles`, a list of `{ label, dir }` | `tools.*`; an object with names as keys | `tools` is for tools, and a tool sees only its own keys. A list has an order for the log and needs no second name | A new `configVersion` |
| 3 | A profile is named in an id by its folder | By its label; by a name that the user gives; by its place in the list | [Decision 4](#4-what-names-a-profile-and-the-ids) | Every id changes once |
| 4 | The label is content | Going with the status, as the project does | A label can be the name of a client. The contract already says of the project "never hidden", and B-109 asked to look at that again | One word in a list |
| 5 | Once the config names profiles, `CLAUDE_CONFIG_DIR` does not count | The variable adds a folder; the variable wins | It is Claude Code's variable, and the hub has it by accident of its terminal. Two hubs of one day would read different folders | One line |
| 6 | A list with one wrong entry counts not at all, for any agent | Skipping the wrong entry | One rule to explain. Half a list looks like a whole one | One condition |
| 7 | At most 8 profiles for one agent | No limit | Each is a timer and a listing a second, for ever. A list of 800 is a mistake | A number |
| 8 | A label has 1 to 24 characters, one line | Any text | It has to fit a line of a tile. `pnpm look` decides whether 24 stays ([decision 6](#6-the-label-on-the-page)) | A number, downwards only before a release |
| 9 | The config is read at the start of the hub | Watching the file | B-114, decision 10. A watcher of a file that an editor replaces is its own item | Add the watcher |
| 10 | No reading of who is signed in | A label from the account | That is in files with credentials, and it is a mail address | — |
| 11 | Two paths that lead to one folder are two profiles, and `doctor` warns | Resolving links at the start | The folder may not exist yet, and a look at the disk at the start can hang | Resolve, once somebody needs it |
| 12 | A notice `config-not-used` | Only a line in the log | Nobody reads the log of a hub that shows tiles | Take the kind out: a new version |

## What was checked, and how

- **Read:** in the code of `main` at e9e1980, or on the branches of B-203 (#86) and B-217 (#85).
- **Tried here:** on Linux, with a throwaway test against the real code. The tests are not on the branch.

| Claim | How it is known |
|---|---|
| `profile` is a field of a source and a part of the id of a session, and is `default` today | **Read:** `packages/agents/src/sources.ts`, `identity.ts`, `claude-registry.ts` |
| `Sources` refuses two sources with the same agent and profile, and takes any number with different ones | **Read:** `refuseTwoOfOne()` |
| The contract of a session has no field for a profile | **Read:** `packages/contracts/src/session.ts` |
| The hub reads no config file today. It gets the environment and the home folder | **Read:** `apps/hub/src/hub.ts`, `reading.ts` |
| `mctl` accepts a config with a top-level section that it does not know, and hands it on | **Tried here:** `loadConfig()` gave `agents` back |
| With a project config, that section is dropped: the merge copies five keys | **Tried here.** So the hub needs the user config alone, which core cannot load by itself today |
| A second question to the helper while one is open gets no answer at all | **Tried here:** the real `StartTimes` with a made-up program. With one source that never happens; with two it would mark tiles "Probably …" at random |
| Listing a folder once a second costs about 0.18 s of CPU an hour, missing or empty | **Tried here:** 3,600 listings, two cores |
| A tile has the agent and the place on the first line of a large tile only, as a text with shorter forms | **Read:** `apps/dashboard/src/tile/words.ts`, `tile.ts` |
| A text of a tile is either a name of the user, which loses its middle, or a text of the page with forms. Not both in one | **Read:** `apps/dashboard/src/tile/fit.ts` |
| B-114 decided: what names a path of this machine is config, and the hub reads it and never writes it | **Read:** its archived design, decision 10 |
| Shared settings go to every device with `status` | **Read:** B-217, `TOPICS` |
| B-203 reads the log of a session below the config folder of its source | **Read:** its design, choice 5 |
| A path is normalised on Windows as this design says | **Not checked.** [The list](#true-about-windows-and-not-checked-here) |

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
  function for that. It is the first time that the hub reads the file; B-114 has allowed it.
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
| A folder that does not exist | Nothing is read and nothing has failed. It is looked for again with every read. `doctor` warns |
| A folder that cannot be listed | That source has failed, with one line in the log. Its sessions get old. The others are read |
| A path on another computer (`\\server\…`) | Not read, as today. The log says so, and `doctor` warns |
| A relative path, a label twice, more than 8 entries, a list that is none | No profile counts. The usual folder is read, and the notice says so |
| A config that is no JSON, or has another `configVersion` | The same |
| An agent that it does not read yet, such as `codex` | Its list is checked as every list, and then not used. `doctor` says so |

### 3. The label, and where a path may show

**The user gives the label,** in the config. m-control makes none up and reads none from an agent.

| | Label | Path of a folder |
|---|---|---|
| The config file | yes | yes |
| `mctl doctor`, in the user's own terminal | yes | yes, as it shows the tools roots |
| A tile, for a device on this machine with `content` | yes | never |
| A device without `content`, and every device elsewhere | `null` | never |
| The log, the audit, the answer of an action, a notice, an error | never | never |
| The id of a session | never | only inside a digest, with the id of the hub |
| The store, `devices.json` | never | never |
| A message that refuses a config | never: the agent, the number of the entry and the field | never |

- **Every real session is `local-only` today,** so no label leaves the machine whatever its scope. The rule is there
  for the day that one may.
- **A label is on every screen of this machine that is signed in,** also on one that others can see. The docs say so:
  choose a word that may stand there.
- **The pictures and the demo** have invented labels only.

### 4. What names a profile, and the ids

A source has two things: a **key**, which goes into the id of its sessions, and the **label**, which is passed on.

| The profile | Its key |
|---|---|
| The one folder of a config without profiles, wherever it is | `default`, as today |
| `.claude` in the home folder, with profiles in the config | `default` |
| Any other folder | A digest of its absolute path. On Windows the path is put into lower case first |

| What the user does | The ids |
|---|---|
| Changes, gives or takes away a label | Stay |
| Adds or removes another profile, or changes the order of the list | Stay |
| Removes a profile | Its tiles are gone after the restart. The others stay |
| Names the folder by another path | Change, for that profile |
| Writes his first list while he used `CLAUDE_CONFIG_DIR` for the hub | Change once, for that folder: it was `default`. Nothing stores an id before B-212 |

**Not taken:** the label as the key (a new word loses every spot that B-212 will store); a name of its own for each
profile (a second word to choose, for no gain); the place in the list (one new entry moves every id after it).

With a start time, a PID names a process on the whole machine, so two profiles can never claim one session. Only two
paths to one folder can ([choice 11](#choices-taken-beside-the-questions)).

### 5. The sources, and the one helper

- **`packages/agents` makes one source for each profile,** and all of them share one view of the processes. The hub
  hands all of them to the one `Sources`, which is built for that. In the log they are `claude`, and `claude-2` for
  the second entry of the list.
- **Each has the times of today:** a read a second, a limit of 5 s, fresh for 10 s.
- **The helper on Windows gets a line in front of it.** Today a second question while one is open gets nothing
  (tried). So the questions wait for each other, in their order. A read waits at most 2 s in all, for its turn and
  its answer, and goes on without start times after that, as today. No answer can be taken for another question: one
  batch is open at a time, as before.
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

- **The first line of a large tile:** the agent, the label, the place. When it is short of room, the place goes, and
  then the label loses its middle. The age of the reading at the other end stays whole.
- **The label is a name of the user and the rest is a text of the page,** and `[mcFit]` takes one kind for one
  element. So the label gets an element of its own in that line. How the two share the room is the one part of this
  design that only a picture can prove.
- **The kitchen sink gets the stages:** a label of 24 characters next to the longest age, in every font; a tile
  without one; a compact tile. If 24 cannot be cut well on the smallest large tile, the limit goes down before the
  merge.
- **One scene of the demo gets two labels,** so that `pnpm ui:shot` shows them.
- **The notice** gets its text: only the usual folder of each agent is read, and `mctl doctor` says why.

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
source for each profile. Until then a list for such an agent is checked and not used.

### 9. The contract and the config

| | What changes | Additive | Version | Who is affected |
|---|---|---|---|---|
| The config | An optional section `agents` | Yes | `configVersion` stays 1 | Nobody. An older `mctl` ignores it (tried). No tool sees it |
| A session in `hub-api` | A field `profile`, a text or `null`, and it is content | Yes | `CONTRACT_VERSION` + 1 | An open page loads itself again, once. A client that parses strictly needs the new number |
| A notice in `hub-api` | A kind `config-not-used` | Yes | The same step | The same |
| The local channel | One more field in the answer to `status` | Yes | — | An older `mctl` ignores it |
| The store, `devices.json` | Nothing | | | |

No ADR: nothing here is hard to reverse but choice 2 and question 2, and both are additions to a contract that an ADR
already covers (ADR-0009 for the config, ADR-0015 for the hub). No migration: a config without the section means what
it meant.

### 10. The size, and the order

An M: five packages, a field of the contract, a text on a tile, the first read of the config by the hub, and a line
in front of the helper that only Windows can prove.

| | Shares with this item | If this item comes first |
|---|---|---|
| **B-217** (#85, built) | The version of the contract and its generated files; the samples | Whoever is second takes the next number and runs `pnpm contracts` again. Minutes |
| **B-203** (#86, a proposal) | The reader and how it is put together in `packages/agents` | B-203 builds on a source for each profile. It reads below the folder of its source, so its design holds. It has to merge `main` |

It does not have to wait for either. **After both is cheaper:** B-203 changes what one source reads, and this item
only makes more of them, so the second is written once over the final reader. B-217 is almost merged.

## True about Windows, and not checked here

| # | What | How it gets checked |
|---|---|---|
| W1 | Two spellings of one folder are one: `D:\x`, `d:/x`, `D:\x\` | A unit test with the Windows rules of `path`, which runs on Linux too |
| W2 | A short name (`PROGRA~1`) and a path with `\\?\` are other spellings that this does not see | Not solved. `doctor` compares what the paths lead to, and warns |
| W3 | Three profiles share one PowerShell, and each read gets its start times | `test/hub-sessions.int.test.ts`, which CI runs on Windows |
| W4 | The line in front of the helper keeps 2 s with a helper that is slow | A unit test with a made-up program and clock |
| W5 | The label on the Xeneon, in the font and the size of the strip | The owner, with `pnpm ui:shot` first |

## Steps for the owner on Windows

1. Write two entries into the config, as `QUICKSTART.md` shows. Run `mctl doctor`: both are listed.
2. Start the hub from a plain terminal. Start `claude` in each profile: two tiles, each with its label.
3. In the Task Manager: one `powershell.exe` below the hub.
4. Change a label, start the hub again: the same tiles, the new word.
5. Put a comma too many into the config and start the hub: the page says that the config was not used.

## Risks / Trade-offs

1. **A label that names a client is on a screen that others see.** → It is the user's word, the docs say where it
   shows, and it never leaves the machine or reaches a log.
2. **A tile of a profile is missing and nothing says so,** because of a typing mistake in a path. → A folder that is
   not there is no fault, so that a profile can be set up before it is used. `doctor` warns. The page cannot say it
   before the stream tells the state of every source, which B-201 asked for as an item.
3. **A folder on a disk that hangs holds one of Node's four file threads,** and each profile can hold one. Four of
   them stop every read of a file in the hub. → A path on another computer is not read. A mapped drive cannot be told
   from a local one; `doctor` cannot either. Known since B-109, and more likely with folders that the user names.
4. **Two paths to one folder show every session twice.** → `doctor` warns.
5. **The line in front of the helper is new code in the part that decides "Probably".** → One batch at a time stays
   the rule; the model test of the helper runs with three askers.
6. **The hub now reads a file with tokens.** → It takes one section of it, and nothing of the file or of an error
   about it reaches a log or a client: the rule of `apps/hub/AGENTS.md`, with a test that plants a marked text.
7. **The label does not fit well,** and the limit of 24 goes down late. → The kitchen sink decides before the merge.

## Documents

- `QUICKSTART.md`: the section, with an example for Windows and for Linux, and that the hub has to be started again.
- `AGENTS.md` → "Contracts": the section `agents` next to `tools.*`. `packages/agents/AGENTS.md`: the profiles, the
  key, the line in front of the helper. `apps/hub/AGENTS.md`: what the log may say of a profile; the new notice.
  `packages/core/AGENTS.md`: nothing of an agent is in core.
- `docs/ROADMAP.md` §3: `profile` of a session is its label. `REVIEW.md`: a label and a path in a log or an error.
- `CHANGELOG.md`. ADR-0015 gets a dated note: the hub reads the user config.
- For the orchestrator: "each with its own hooks" of the item is B-202's; the item is an M.
