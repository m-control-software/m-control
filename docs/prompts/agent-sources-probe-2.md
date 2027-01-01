# Prompt: second look at the agent sources (O-8, local, read-only)

The first probe answered most of B-024. These are the questions it left open.

Before you paste this, prepare four things and leave them waiting:

1. Claude Code in a terminal, stopped at a **permission prompt**.
2. Claude Code in VS Code, open and idle.
3. A Copilot chat in VS Code, stopped at a **tool confirmation**.
4. Cursor (or Grok Build), stopped at a **command approval**.

Then paste everything below the line into another Claude Code session, in a
scratch folder. Skip what you do not have; the prompt handles gaps.

---

## Task

Answer six questions about which local sources show the state of my AI agent
sessions. Change nothing.

## Hard rules

1. **Read-only.** Do not edit settings or files, install anything, or touch,
   answer or stop any session. The only writes allowed are the report and one
   temp folder.
2. **Field names, statuses and counts only.** Never record titles, prompts,
   repository names, branches, working directories or message text.
3. **Never print a token.** `peerToken` and `connectionToken` are credentials:
   say only that the field exists. Do not connect to any endpoint.
4. Do not suggest or try a way around a policy.
5. If a step fails, record how and continue.

Write the report to
`%USERPROFILE%\.m-control\baseline\<yyyy-MM-dd>-<hostname>-AGENT-SOURCES-2.md`.

## Questions

1. **Permission or question?** Ask me for the PID of the Claude session at the
   permission prompt, or find it from its process. Read
   `~\.claude\sessions\<pid>.json` for that PID only. Record `status`,
   `waitingFor`, `kind`, `entrypoint`. Then ask me to deny the prompt and record
   the same fields again.
2. **Claude in VS Code.** Is there a `<pid>.json` for it? Record the same fields.
   Does `claude agents --json` list it?
3. **Process start time.** For three live Claude PIDs, compare `procStart` and
   `procStartFt` with `(Get-Process -Id <pid>).StartTime.ToFileTimeUtc()`. Record
   the units and whether they match exactly. Inside one PowerShell that is already
   running, time ten `Get-Process -Id` lookups.
4. **VS Code agent host.** Does
   `%APPDATA%\Code\agent-host\local-endpoint\entries\` exist and hold files? Record
   the field names, `type`, `schemaVersion`, `protocolVersion`, and whether the
   endpoint is a pipe. Record the VS Code version, and whether the settings
   `chat.editor.preferCopilotHarness` and `chat.defaultToCopilotHarness` or a
   policy for them are set. Say whether the waiting chat also appears under
   `~\.copilot\session-state\`, and if so the **types** of its last ten events.
5. **Cursor and Grok Build.**
   - Open Cursor's `state.vscdb` read-only, with a time limit of 10 s per query.
     List its table names. If `composerHeaders` exists, show
     `EXPLAIN QUERY PLAN` for the newest row by `lastUpdatedAt`; run that query
     only if the plan uses an index. For that one id, read
     `composerData:<id>` from `cursorDiskKV` by exact key and record its
     top-level field names and the values of `status` and
     `hasBlockingPendingActions` only.
   - Does `~\.grok\active_sessions.json` exist? Record its field names. In the
     newest session's `events.jsonl`, record the types of the last ten events and
     any `phase` values.
6. **Ports.** `netsh interface ipv4 show excludedportrange protocol=tcp`: does any
   range overlap 47800–47820?

## Finish

Print at most 12 lines: the report path, then one line per question with its
answer.
