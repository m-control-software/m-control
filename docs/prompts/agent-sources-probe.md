# Prompt: what can m-control see on this machine? (B-024, local, read-only)

Paste everything below the line into Claude Code on the work machine, in a
scratch folder. Keep two or three other agent sessions open while it runs, for
example Claude in a terminal, Claude in an IDE, and a Copilot or Cursor chat.
Leave one of them waiting at a permission prompt if you can.

---

## Task

Find out which sources a local dashboard can use to show the status of my AI
agent sessions on this machine, and why my existing Claude hooks have never
written their registry. Change nothing.

## Hard rules

1. **Read-only.** Do not edit settings, hooks, policies or repositories. Do not
   install or update anything. Do not start, stop, attach to or reply to any
   session. The only writes allowed are the report folder and one temp folder.
2. **Counts and field names, not contents.** Never record session titles,
   prompts, summaries, repository names, branches or working directories.
3. **No secrets.** Print key names; replace values that look like credentials
   with `<redacted>`.
4. **Managed settings belong to an administrator.** Report what they say. Never
   suggest or try a way around them.
5. If a step fails, record how and continue.

Write the report to
`%USERPROFILE%\.m-control\baseline\<yyyy-MM-dd>-<hostname>-AGENT-SOURCES.md`.

## Steps

1. **Policies.** Look for managed settings and report only the keys below, with
   their values and the file or registry key they come from, or "not set".
   Get the current locations from the official Claude Code and Copilot docs
   rather than from memory.
   - Claude Code: `allowManagedHooksOnly`, `disableAllHooks`,
     `allowedHttpHookUrls`, `httpHookAllowedEnvVars`, `disableAgentView`,
     `disableRemoteControl`. Check user, project and managed levels.
   - Copilot CLI: whether `C:\ProgramData\GitHub\Copilot\policy.d\` holds any
     files (names only).

2. **Native Claude session list.** Run `claude agents --json` and
   `claude agents --json --all`, five times each. Record: whether it works; the
   median and worst time; the field names; the count per `kind`, `status`,
   `state` and `waitingFor`. Say whether the sessions I have open in a
   terminal and in an IDE are included, and whether the one at a permission
   prompt shows as `waiting`. Before and after, check
   `claude daemon status`, so we know whether listing starts a background
   service.

3. **Session files.** Say whether `~\.claude\sessions\` exists and holds one
   file per live process. If so, list the field names only.

4. **Do the installed hooks run at all?** Do not edit the settings.
   - Ask me to open `/hooks` in another session, and to tell you whether the
     five m-control entries are listed there and whether any notice says hooks
     are restricted.
   - Search Claude Code's existing debug logs, if there are any, for
     `claude-session-hook`. Record whether it was started, and any exit code or
     error (redacted).

5. **Does the hook work by itself?** Run it by hand with its state redirected,
   so the real registry is not touched:
   - set `M_CONTROL_STATE_DIR` to a new folder under `%TEMP%`, for this child
     process only;
   - pipe `{"session_id":"probe","hook_event_name":"Stop","cwd":"C:\\probe"}` to
     `node <path>\claude-session-hook.js`, using the path from
     `~\.claude\settings.json`;
   - record the time taken, the exit code, and whether `claude-sessions.json`
     appeared in that folder. Repeat with `SessionStart`. Then delete the temp
     folder.
   - Run the same `Stop` test through Git Bash, with the command string exactly
     as it is in `settings.json`, because Claude Code uses Git Bash for hooks
     on Windows when it is installed.

6. **Cost of starting a process here.** Five runs each, median and worst:
   `node -e 0`, `powershell.exe -NoProfile -Command exit`,
   `pwsh -NoProfile -Command exit`, and one
   `Get-CimInstance Win32_Process -Filter "ProcessId=$PID"` inside an already
   running shell.

7. **Copilot CLI.** Version; whether `~\.copilot\session-state\` exists, with
   the number of sessions and the file names inside one of them; whether any
   `inuse.*.lock` belongs to a live process; which events the existing hook file
   uses (names only).

8. **Cursor.** Which of `%APPDATA%\Cursor`, `~\.cursor` and `~\.grok` hold recent
   data (newest modified date only); whether `agent ls` works and which fields
   it shows; which events `~\.cursor\hooks.json` uses (names only). Do not open
   the large `state.vscdb`.

9. **Can a hub live here?** Without changing anything, say whether a per-user
   scheduled task or Startup shortcut looks possible without admin rights, and
   whether anything already listens on ports 47800–47820.

## Finish

End with a table: source, works here (yes, no, or unknown), latency, and what it
can tell us (working, waiting for permission, waiting for input, done). Then
state the most likely reason the registry was never written, and the evidence
for it. Print at most 15 lines in the chat, starting with the report path.
