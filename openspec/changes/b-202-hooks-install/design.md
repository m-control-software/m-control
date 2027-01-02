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

Alternative: all of it in `mctl`. Not taken: ROADMAP §3 puts what is written for each agent next to its reader, and
`mctl hub hooks status` needs the same parse that `install` needs.

### 2. A handler is recognized by what it starts

Ours: a handler whose `args` name `launch.js`, `--hook` and `apps/hook/report.js`. An old one: a `command` that names
`claude-session-hook.js`, with or without the launcher. Nothing else is a mark: no comment and no extra key, because
Claude Code may refuse or drop a key that it does not know (not confirmed).

What `install` writes for each of `PermissionRequest`, `PermissionDenied` and `Notification` is a group of its own, at the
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

`JSON.parse`, then `JSON.stringify` with the indent that the file has (2 spaces when it cannot be told) and its line
ends and last line. The order of keys stays, because an object keeps it. A file that was not written in that form is
changed in form once; the backup has the old one.

Refused, with a word for each: cannot be read; not JSON; no object; `hooks` of another shape; a link.

- **Comments:** refused. Alternative: a parser that keeps comments, which is a dependency for a case that Claude Code
  itself may not accept.
- **A link:** refused, and the message gives the entry to add by hand. Alternative: write the target. The target can be
  in a repository of the user or in a store that nobody may write; replacing the link would cut it off from there.
- **Changed meanwhile:** compared by content right before the rename. A moment is left between that look and the
  rename; the backup covers it.

### 4. One backup for each change, next to the file

`settings.json.m-control-<UTC time>.bak`, with the rights of the original, the newest three kept. Next to the file and
not in the state folder: the file can hold tokens, and a copy elsewhere is what ADR-0009 rule 4 forbids for the hub
and what nobody would look for.

### 5. A policy that is seen stops `install`, and is never proof

`packages/agents/src/claude-policy.ts` is `lib/hook-policy.js` carried over: the cache of the server settings, the
managed file and its folder of parts, and on Windows two keys of the registry, read with `reg.exe` with `windowsHide`.
It looks for `allowManagedHooksOnly` and `disableAllHooks`. It cannot see a policy of macOS, one of the server without
a cache, or which of several wins: `status` says so in one sentence. `install` refuses where one is seen, because the
hooks would be dead text in the file. There is no option to install all the same: whoever needs it says so, and it is
added then.

### 6. The version that starts a command without a shell

It is 2.1.139, by the changelog of Claude Code. Where it is not known how to tell the version of the Claude Code of a
folder without starting it, which took 5 to 9 s on the machine of B-024, `install` does not check, and `status` says
the version that is needed. The requirement says "when m-control can tell".

## Risks / Trade-offs

- **Claude Code may read its settings only at its start.** → `install` says: "sessions that run now get the hooks when
  they are started again." The page of Claude Code says that a changed file is "normally" picked up; not tried.
- **A user with hooks in `settings.local.json` or in a project** is not seen by `status`. → It says "in the settings of
  the user", and looks at that file alone.
- **Grok Build reads the same file** and runs the handler too. → Part 1: the program sends nothing then.
- **The form of the file changes once** for whoever wrote it by hand in another form. → The backup.

## Steps for the owner

On the machine with the policy, after an install of a version that has this part:

1. `mctl hub hooks status`. You should see one line for each profile, "blocked by policy" with the name of a setting, and
   whether old hooks of `agent-status` are there.
2. `mctl hub hooks install`. You should see that nothing was changed, and why. Exit code 1.
3. Only if step 1 named old hooks: `mctl hub hooks remove`. You should see how many were taken out and the name of a
   backup. Then open Claude Code and run `/hooks`: none of m-control is listed.

On a machine where hooks run (none today): `install`, start Claude Code in a terminal, let it ask for a permission, and
look at the tile.

## Open questions for the owner

None beyond question 1 of part 1: this part is option C there.
