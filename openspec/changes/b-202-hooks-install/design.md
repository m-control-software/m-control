# Design

## Context

Part 1 (`b-202-hook-ingest`) has the program, the route and the rules; its `design.md` has the facts about the agents,
with dates. This part is only about the settings file.

- `tools/agents/agent-status/index.js` (`setupClaudeHooks`) is what exists: it parses `settings.json`, rewrites the whole
  file in place with `JSON.stringify`, makes no backup, and writes a command for a shell. `lib/hook-policy.js` looks for
  a policy, and says in its header what it cannot see.
- The profiles of Claude Code are the config folders of `packages/agents/src/profiles.ts`; a label can be the name of a
  client, and a path has the name of the user.
- `packages/agents` changes no file of an agent (its guide), and only the CLI installs hooks (ADR-0015).
- A settings file of Claude Code can hold tokens, in `env`.

## Goals / Non-Goals

**Goals:** a user can install, see and undo the hooks without fear for the file; a second run is free; a file that is
not understood is never touched.

**Non-Goals:** the other agents; the managed configuration; a merge of JSON with comments.

## Decisions

### 1. The new text is made by a pure function, and `mctl` writes it

`packages/agents/src/claude-hooks.ts`: the text of a settings file and the path of the launcher in, and out either the
new text with a report (added, replaced, old ones removed), or a word that says why not. It opens no file. `mctl` reads,
checks for a link, writes the backup, writes a temporary file in the same folder, reads the original again, compares,
and renames. So the rule of the guide of `packages/agents` holds, and every rule of this part is tested without a disk.

Three pieces: the text, `claude-hooks.ts`; the file, `apps/mctl/src/foreign-file.ts`, which knows no agent and no JSON, so
that B-205 and B-206 can use it for theirs; and the command with its words, `hub-hooks-settings.ts`. Which events get a hook
is not written here a second time: `install` takes the names of the table in `claude-events.ts`, which also says what
each one means.

Alternative: all of it in `mctl`. Not taken: ROADMAP §3 puts what is written for each agent next to its reader, and
`mctl hub hooks status` needs the same parse that `install` needs.

### 2. A handler is recognized by what it starts

Ours: a handler whose `args` name `launch.js`, `--hook` and `apps/hook/report.js`. An old one: a `command` that names
`claude-session-hook.js`, with or without the launcher. Nothing else is a mark: no comment and no extra key, because
Claude Code may refuse or drop a key that it does not know (not confirmed). `--hook` has to stand between the two, and an
old command has to be that one command: one that also runs a program of the user is his, and is left alone.

What `install` writes for each of `PermissionRequest` and `Notification` is a group of its own, at the
end of the list of that event:

```json
{ "hooks": [ { "type": "command", "command": "node",
               "args": ["<home>/.m-control/app/launch.js", "--hook", "apps/hook/report.js", "claude"],
               "timeout": 5 } ] }
```

`node` is found on the PATH, as by the launchers of ADR-0016: a full path would break with the next update of Node under
a version manager. The path of the launcher is the only path of the user in the file, and the file is his.

Alternatives:

- **A command for a shell,** as today. On Windows without Git Bash that shell is PowerShell, which is the 3.5 s that the
  item forbids.
- **One group with a matcher for all events.** Events are keys, so there is nothing to share.
- **A plugin of Claude Code** in place of the settings. A policy that allows managed hooks only blocks plugins too, and it
  is a second thing to install.

### 3. The file is parsed as plain JSON, written with its own indent, and otherwise refused

`JSON.parse`, then `JSON.stringify` with the indent that the file has (2 spaces when it cannot be told), its line
ends, its last line and the mark at its start. A file that was not written in that form is changed in form once; the
backup has the old one.

**JSON.parse loses things without a word:** the first of two equal names, digits of a long number, the place of a name that
is a number. So the text without its blanks has to be the same as `JSON.stringify` of what was read, with each text in it
written in one way. If not, the file is refused. That one comparison covers every case at once, also those that nobody has
thought of, and a test with random settings shows that `remove` gives back every byte of before `install`.

Refused, with a word for each: cannot be read; may not be written to; larger than a megabyte; not UTF-8, where a wrong byte
would become another sign; not JSON; no object; `hooks` of another shape; not the same after a change; a link, or a second
name.

- **Comments:** refused. Claude Code does not take them either: tried with 2.1.358, it says "Invalid or malformed JSON" and
  uses nothing of the file.
- **A byte order mark:** kept. Claude Code takes such a file (tried).
- **An empty file:** refused, although Claude Code takes it. It can be one that another program is just writing.
- **Alternative: cut out only the value of `hooks`.** Every other byte would stay in every file, also a number of 40 digits.
  Not taken: it needs a parser of our own that knows places, for files that no program writes.
- **A link:** refused, and the message gives the entry to add by hand. Alternative: write the target. The target can be
  in a repository of the user or in a store that nobody may write; replacing the link would cut it off from there. The
  same is true for a second name of a file. A link or a junction in the place of the **folder** is fine: everything happens
  in the folder that it leads to.
- **Write-protected:** refused. A rename would not ask.
- **Changed meanwhile:** compared by content and rights, with nothing between that look and the rename. Some microseconds
  are left. What another program wrote in them is lost, and the backup does not have it: it has what both began with. No
  lock helps, because Claude Code would not know of it.
- **Two `mctl` at once:** no lock either. Both begin with the same content, so whichever is last, nothing of anybody else is
  lost.

### 4. One backup for each change, next to the file

`settings.json.m-control-<UTC time>.bak`, with the rights of the original, the newest three kept. Next to the file and
not in the state folder: the file can hold tokens, and a copy elsewhere is what ADR-0009 rule 4 forbids for the hub
and what nobody would look for. The message says that the tokens are in it.

- **Made with `wx` and the rights of this user alone,** and only then given the owner and the rights of the original. When
  that is not possible, nothing is changed.
- **On Windows it has the rights that the folder gives,** and the new settings file too: Node knows no others, and to start a
  program for them is what an antivirus looks at. Whoever gave that one file tighter rights than those of the folder loses
  them. `mctl` cannot see that and does not say it.
- **Deleted is only what has our name with a time in it, and is a file.** The one that was just written is never
  deleted, also when the clock was set back. An unfinished file of a run that was killed has such a name too, and is
  taken away by a later run after a minute.
- **A change that did not happen leaves nothing,** no copy either.
- **The file is read once more after the rename.** An antivirus that puts the old one back would not be seen otherwise.
- **A rename that Windows refuses** because somebody has the file open is tried for three seconds, each time with a new look.

### 5. A policy that is seen stops `install`, and is never proof

`packages/agents/src/claude-policy.ts` is `lib/hook-policy.js` carried over: the copy of the settings of the server in
each config folder, the managed file and its folder of parts, and on Windows two keys of the registry, read with `reg.exe`
with `windowsHide`. It looks for `allowManagedHooksOnly`, `disableAllHooks`, and, new, `strictPluginOnlyCustomization`, which
locks hooks too by the page of Claude Code of 2027-01-02. It cannot see a policy of macOS, one that a program computes, one
of the server without a copy, or which of several wins: the words say so, with a policy and without one. `install`
refuses where one is seen, because the hooks would be dead text in the file. There is no option to install all the same:
whoever needs it says so, and it is added then.

`reg.exe` runs for `install` and `status` only, once for each key whatever the number of profiles, and never for
`remove`, `doctor` or the hub. No PowerShell. When it cannot start, the words say that a place could not be read. That nobody
may look at a key cannot be told from no key: `reg.exe` has one code for both.

`disableAllHooks` in the settings of the user himself is no policy. Then the hooks are written, and `status` and `install`
say that they do not run.

### 6. The version that starts a command without a shell

It is 2.1.139, by the changelog of Claude Code. Starting Claude Code to ask took 5 to 9 s on the machine of B-024. But a
session that runs has its version in its session file, next to the credentials that this reader never takes. So `install`
refuses for a folder in which only older ones run. Where none runs nobody can tell: it goes on, and `status` names the
version.

What an old one does, tried with 2.1.138: it ignores `args` and runs `node` alone, which reads the payload as a program,
finds that it is none and ends with 1. Claude Code goes on, and shows a line "hook error" for each event. Nothing of the
payload runs.

### 7. What the real Claude Code showed

2.1.358 on Linux, in an empty config folder of its own, with a made-up service in the place of the API, on 2027-01-02:

| Question | Seen |
|---|---|
| Does a running session take a changed file over? | Yes, within 3 s: a file that came up by a rename, and one from which the hooks were gone |
| Does Claude Code keep the hooks when it writes the file itself? | Yes. It writes by a rename too, keeps keys that it does not know, and can change the order of the keys. So the order in a handler is no difference |
| What does a tile say at a permission? | "Waits for a permission", by the file alone and at once. The hook adds nothing there |
| And at the dialog of auto mode that its check cannot run? | By the file alone "probably waits", for as long as it is open. With the hooks that becomes sure after about six seconds, and ends with the dialog |
| `/hooks` in Claude Code | "2 hooks on 2 events" |
| After `remove` | The settings are `{}`, and the same dialog stays at "probably" |

A wait that only a hook knows, which a tile shows as "probably waits" by the hook alone, did not come up here. That path is
tested with a made-up session.

## Risks / Trade-offs

- **On Windows nobody has seen a running session take the file over.** → `install` says to start it again if it does not.
- **A policy that is seen and overruled by another one** makes `install` refuse for nothing. → The entry can be added by hand.
- **The config folder is in a repository or is synced.** → So is the settings file. The backup is next to it, and an ignore
  list may name only the first. The message names the copy and the tokens.
- **A user with hooks in `settings.local.json` or in a project** is not seen by `status`. → It says "in the settings of
  the user", and looks at that file alone.
- **Grok Build reads the same file** and runs the handler too. → Part 1: the program sends nothing then.
- **The form of the file changes once** for whoever wrote it by hand in another form. → The backup.

## Steps for the owner

On the machine with the policy, after an install of a version that has this part:

1. `mctl hub hooks status`. You should see one line for each profile, "blocked by policy" with the name of a setting, and
   whether old hooks of `agent-status` are there. If it says that it saw no policy, tell the orchestrator: then there is none
   that `mctl` can see, and step 2 would write the hooks, so leave it out.
2. `mctl hub hooks install`. You should see that nothing was changed, and why. Exit code 1.
3. Only if step 1 named old hooks: `mctl hub hooks remove`. You should see how many were taken out and the name of a
   backup. Then open Claude Code and run `/hooks`: none of m-control is listed.

On a machine where hooks run (none today): `install`, start Claude Code in a terminal, let it ask for a permission, and
look at the tile.

## Open questions for the owner

None beyond question 1 of part 1: this part is option C there.
