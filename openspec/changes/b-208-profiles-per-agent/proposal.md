# Proposal

## Why

Somebody who keeps two config folders of Claude Code, such as a private and a work one, sees the sessions of one of
them today, and nothing says that the others are missing. Which one he sees depends on the terminal that started the
hub: it reads the folder that `CLAUDE_CONFIG_DIR` names there, and `.claude` in the home folder otherwise. A hub that
starts at logon (B-108) has no such terminal. The model was built for more than one profile (B-201), and B-109 left
the one folder as a choice that this item replaces.

## What Changes

- **The user config can name the config folders of an agent,** in a new section `agents`, each with a label if the
  user wants one. The hub reads it at its start. Without that section everything is as today.
- **Each folder is a profile with a source of its own:** its own timer, time limit and state. One that hangs, fails
  or is missing changes nothing for the others.
- **A session carries the label of its profile.** It is a new field `profile` of a session in the contract, and it is
  content, as the title is: a device without the scope `content` gets `null`, and so does every device elsewhere for
  the sessions of today.
- **Every tile shows the label in the line of the title:** "work · Fix the sync", or "work" alone. The owner chose that
  on 2027-01-01.
- **The id of a session does not depend on the label.** A profile is named in the id by its folder, so a new label
  changes no id, and the usual folder keeps the ids of today.
- **On Windows all profiles share the one PowerShell** that answers for start times. Their questions wait for each
  other, no read waits longer than the 2 seconds of today, and none waits while it starts.
- **A config that the hub cannot use does not stop it.** It reads the one folder of before and says so: in its log, in
  `mctl hub start` and `status`, and as a notice on the page. A mistake for a tool is no reason for that.
- **`mctl doctor` checks the profiles** and says what is wrong with one, by the number of its entry. Its output gets
  pasted, so it shows no label and no path.
- **The contract gets one version more.** The config keeps `configVersion` 1: the section is optional, and an older
  `mctl` ignores it.

## What a user notices

1. **With one folder, and no `agents` in the config: nothing.** The same tiles, the same ids, no label. Only when the
   config is no valid JSON, the page says now that it was not used: the hub cannot know whether folders are in it.
2. With two folders in the config, the sessions of both are on the board, and each tile of a folder with a label
   says it.
3. He changes a label and starts the hub again: the tiles say the new word, and each is the same session as before.
4. He names a folder that does not exist yet: nothing is shown for it and nothing has failed. The first session that
   is started there shows up. `mctl doctor` says that the folder of that entry is not there.
5. He breaks the config with a comma: the hub still starts, shows the sessions of one folder, and the page says that
   the config was not used.
6. On Windows there is still one hidden PowerShell, however many profiles he has.

## Where the item is wrong, too small or too early

- **The item is a small M, not an S.** Making two sources is small. Around it are the first read of the config by the
  hub, a line in front of the helper on Windows, and for the label a field of the contract.
- **"Each with its own hooks"** is B-202, which already says "per agent and per profile". This item makes ready what
  B-202 needs for it: one list of the profiles with their folders that `mctl` can ask for too, and a name of a
  profile that does not change with its label. Nothing here installs or reads a hook.
- **"Accounts":** m-control never reads who is signed in to an agent. That is in files with credentials, and it is a
  mail address. The label is the user's own word for the account.
- **It is built after B-203 and B-217,** which change files that this item changes too
  ([design.md](design.md#12-after-b-203-and-b-217)).

## Not part of this change

| What | Item |
|---|---|
| Hooks for each profile: install, remove, status, and what a hook sends | B-202 |
| A reader of another agent. The config, the label and the ids are ready for each of them | B-204 to B-206 |
| A sensitivity for each profile, so that the sessions of one may leave the machine | Phase 7, after D-15 |
| A command of `mctl` that writes the section | when the owner asks for it ([choice 2](design.md#choices-taken)) |
| A page of the settings that lists the profiles | with "Settings → Agents" of the design |
| Grouping or sorting the tiles by profile | B-212 |
| `agent-status` uses the profiles | B-213 |
| A change of the config while the hub runs | not planned: start the hub again |

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `config`: the section `agents` with the profiles of each agent, who reads it, and what makes it unusable.
- `agent-sessions`: what a profile is, what names it in the id of a session, and that a session carries its label.
- `claude-sessions`: the sessions are read from the folder of each profile; each is read by itself; all share the
  helper on Windows.
- `hub`: a real hub reads the profiles from the user config at its start; a config that it cannot use does not stop
  it, and it says so; what the log says of a profile.
- `hub-api`: a session has `profile`, which is content; one more kind of notice.
- `dashboard`: where a tile shows the label; the text of the new notice.
- `cli`: `mctl doctor` checks the profiles; `mctl hub start` and `status` say that the config was not used.

## Impact

- **Code:** `packages/core` (one function that loads the user config alone), `packages/agents` (the profiles, one
  source for each, the shared helper, the label), `packages/contracts` (one field, one kind of notice, the version),
  `apps/hub` (reads the config, the notice, the log, `check.ts`), `apps/mctl` (`doctor`, the text for the notice),
  `apps/dashboard` (the tile, the kitchen sink, the text of the notice), one scene of the demo.
- **The contract:** additive. `CONTRACT_VERSION` rises by one; an open page loads itself again, as for every version.
- **The config:** additive and optional. `configVersion` stays 1. No migration: a config without the section means
  what it meant.
- **Stored data:** nothing. No table, no file, nothing in `devices.json`.
- **Environment:** no new variable. `CLAUDE_CONFIG_DIR` counts as before while the config names no profile of Claude
  Code, and not at all once it does.
- **Dependencies:** none.
- **Docs:** listed in [design.md](design.md#documents).
