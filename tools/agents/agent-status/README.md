# agent-status

> One dashboard for all your pending AI coding-agent sessions — Claude Code,
> Codex CLI, Cursor background agents, and GitHub Copilot coding agent.

If you run multiple simultaneous agent sessions across tools, this answers
"who has replied and who is still working?" in a single command instead of
tab-cycling through every app.

## Usage

```bash
mctl run agent-status                          # all providers, last 24h
mctl run agent-status providers=claude-code,cursor
mctl run agent-status maxAgeHours=8            # narrower window; a number above 0
mctl run agent-status showIdle=true            # include closed and stale sessions
mctl run agent-status debug=true               # provider-level diagnostics (what was scanned/found)
mctl run agent-status providerTimeoutSeconds=20 # default 12, per provider
mctl run agent-status --json                   # raw NDJSON for scripting/widgets

# Poor man's live widget:
watch -n 30 mctl run agent-status
```

## Statuses

| Status           | Meaning                                                                        |
| ---------------- | ------------------------------------------------------------------------------ |
| `awaiting-input` | The agent is waiting on **you** (a permission, a question, a reply, a PR)      |
| `working`        | The agent is actively doing something right now                                |
| `failed`         | The agent errored or expired                                                   |
| `unknown`        | The source reports something this tool cannot interpret                        |
| `idle`           | Open but not running a turn, or closed / stale (hidden unless `showIdle=true`) |

This is also the order of the list. `summary` in the `result` payload counts all
but `idle`; the summary line mentions `unknown` only when there is one.

Each agent also carries `verified: true|false` — whether the status is backed
by a live-process check (start time/hooks/PID/API) or not.
Unverified `awaiting-input` is marked `(unverified)` in the output.

## Claude Code: live sessions

Claude Code keeps one file per running session, `~/.claude/sessions/<pid>.json`,
for the terminal, the VS Code extension and the desktop app. When that folder
exists it is the truth, and no hooks are needed:

- **Open sessions are always listed**, also when idle.
- **A log without a running session is closed**, however new it is. Closed
  sessions are listed only with `showIdle=true`.
- If the folder exists but cannot be read, the provider is **failed**, not empty.

| Claude Code says                                       | Shown as                                              |
| ------------------------------------------------------ | ----------------------------------------------------- |
| `busy`                                                 | `working`                                             |
| `waiting`                                              | `awaiting-input`, reason in `waitingFor`              |
| `waiting` for `dialog open`                            | `idle`, as `idle · dialog open`, first among the idle |
| `idle`                                                 | `idle`; a finished turn is not a request              |
| anything else, or a session file that cannot be parsed | `unknown`                                             |

An open dialog can block a turn, or be a menu you opened yourself. The session
file does not tell which, so it is shown but not counted as awaiting input.

Extra fields on these agents in the `result` payload:

| Field         | Meaning                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `live`        | `true` = the session is open, `false` = closed. Absent where the tool cannot know                                                                                                         |
| `waitingFor`  | The wait reason, as Claude Code writes it                                                                                                                                                 |
| `entrypoint`  | Where it runs, as Claude Code writes it: `cli` (terminal), `claude-vscode`, `claude-desktop…`                                                                                             |
| `statusSince` | When the status last changed. Absent when Claude Code does not say; the text then shows no age                                                                                            |
| `lastTurn`    | Idle only. `finished` = the agent spoke last; `none` = no turn yet; `unknown` = anything else, such as an interrupted turn, a turn that failed (API error, usage limit) or an open dialog |

`verified` is `true` when the process start time matches the session file, so a
reused process ID is not mistaken for the session. That check exists on Windows
only; elsewhere, and when the start time cannot be read, an open session is
`verified: false`.

The session files are undocumented and also hold credentials. `lib/claude-sessions.js`
picks the few fields it needs one by one and never reports a parse error's text.
The folder is always `~/.claude/sessions`, also when `claudeProjectsDir` is set.

## Older Claude Code versions: hooks

These hooks are only for this tool, and only for a Claude Code without `~/.claude/sessions`. The dashboard has hooks of its
own, `mctl hub hooks install`, which starts no PowerShell. It takes these out, and so does `mctl hub hooks remove`.

Without `~/.claude/sessions` the tool has only the logs, which cannot
distinguish "agent replied, waiting for you" from "terminal was closed".
Lifecycle hooks fix that:

```bash
mctl run agent-status setup=claude-hooks     # setup=remove-claude-hooks to undo
```

It needs an installed m-control (`scripts/install.ps1` or `install.sh`), also when you
run it from a checkout: the hooks start `~/.m-control/app/launch.js`, which runs the
hook of the installed version. So an update of m-control needs no new setup, and a broken
install does not disturb Claude Code: the hook then does nothing, without a message. Hooks from
before 0.6.0 point into the checkout; run the setup once more to replace them.

This installs Claude Code lifecycle hooks (in `~/.claude/settings.json`,
after backing it up) that maintain a live-session registry at
`~/.m-control/state/claude-sessions.json`:

- `SessionStart` / `UserPromptSubmit` → session registered as `working` (with its PID)
- `Stop` → `awaiting-input` (agent replied)
- `Notification` → `awaiting-input` (permission prompt / needs attention)
- `SessionEnd` → removed from the registry

On every run the tool verifies each registered PID is still alive, so even a
killed terminal (where `SessionEnd` never fired) is reported as closed and
pruned. Restart any running Claude Code sessions after installing. The registry
is ignored once `~/.claude/sessions` exists; remove the hooks then.

**Managed policy.** An organization can block user hooks (`allowManagedHooksOnly`
or `disableAllHooks` in
[managed settings](https://code.claude.com/docs/en/managed-settings)). When setup
finds such a setting, it installs the hooks but warns, naming the setting and where
it is: the hooks may never run. It does not work out which policy wins when there
are several. It looks in the managed settings files, the Windows registry policy,
and `~/.claude/remote-settings.json`, the local cache of a server-managed policy. It
cannot see a server-managed policy that is not cached, or a macOS configuration
profile.

Without hooks the tool falls back to heuristics, with one hard guarantee: if
**no** `claude` process is running on the machine, stale sessions are reported
as closed, never as `awaiting-input`. The same process-scan guard applies to
Codex (which has no hook API).

## Providers

| Provider      | Source                                                                | Needs config?    |
| ------------- | --------------------------------------------------------------------- | ---------------- |
| `claude-code` | Session files in `~/.claude/sessions/`, logs in `~/.claude/projects/` | no               |
| `codex`       | Local Codex CLI session logs in `~/.codex/sessions/`                  | no               |
| `cursor`      | Cursor **cloud Background Agents** API (`api.cursor.com`)             | `cursorApiKey`   |
| `cursor-ide`  | Chats/agents inside the **Cursor desktop app** (local SQLite state)   | no (Node ≥ 22.5) |
| `copilot`     | GitHub API — open PRs authored by the Copilot coding agent            | `githubToken`    |

Note the Cursor split: the API only knows about cloud Background Agents
(launched from cursor.com/agents or "run in background"); sessions inside the
desktop IDE never appear there. `cursor-ide` covers those by reading Cursor's
local state (`workspaceStorage`/`globalStorage` `state.vscdb`) via `node:sqlite`.
If no Cursor process is running, IDE sessions are reported closed.

Cursor's global store keeps every conversation and can exceed 10 GB. The
provider therefore reads it only through the key index, copies a locked
database only up to 256 MB, and runs in a child process that is stopped after
`providerTimeoutSeconds`. The queries are in `lib/cursor-store.js`.

Providers that lack config or local data are **skipped** with a log line — never
an error. A provider that breaks or runs out of time is reported as **failed**
(`"failed": true` in `providers[]`, a warning in the output) and the others
still return. So is one with a config key below that is not a string, or with a
token that holds a line break or another character that cannot be sent; nothing is
sent then. So is one whose answer is not the list that the API promises. Read a failed
provider as "unknown", not as "nothing waiting".

The tool itself never writes the two tokens to the output. A reason names the key and
the type, not the value, and a failed request is described in the tool's own words,
because `fetch` can quote the token in its message. Names, titles, statuses and links
are shown as Cursor and GitHub return them, so a token that one of them put there would
be shown too. Whitespace around a token is ignored.

Claude Code **web** sessions have no public status API yet; local sessions are
covered.

## Config

All keys optional, under `tools.agent-status` in `~/.m-control/config.json`, or in
`.m-control/config.json` of the folder you run `mctl` from, which wins per key:

| Key                 | Description                                                                                                                               |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `cursorApiKey`      | Cursor API key (see below)                                                                                                                |
| `githubToken`       | GitHub PAT (see below)                                                                                                                    |
| `githubOwners`      | Comma-separated owners/orgs to scope the Copilot PR search. Default: PRs involving you or awaiting your review                            |
| `claudeProjectsDir` | Override the Claude Code projects dir                                                                                                     |
| `codexSessionsDir`  | Override the Codex sessions dir                                                                                                           |
| `cursorIdeDir`      | Override the Cursor `User` dir (default: `%APPDATA%\Cursor\User` / `~/Library/Application Support/Cursor/User` / `~/.config/Cursor/User`) |

### Getting the tokens

**Cursor** — [cursor.com/dashboard](https://cursor.com/dashboard) →
**Integrations** → **API Keys** → _Create API Key_ (requires a plan with
Background Agents). Copy the `key_...` value:

```json
"tools": { "agent-status": { "cursorApiKey": "key_..." } }
```

**GitHub Copilot** — [github.com/settings/tokens](https://github.com/settings/tokens)
→ _Generate new token (classic)_ → scope: `repo` (private repos) or
`public_repo`. Fine-grained tokens also work with _Pull requests: read_ +
_Contents: read_ on the relevant repos:

```json
"tools": { "agent-status": { "githubToken": "ghp_...", "githubOwners": "your-org" } }
```

## How local status is inferred (fallback heuristics)

For Codex, and for Claude Code when neither session files nor the hook registry
are available:

- Session file modified in the last `activeSeconds` (default 120) → `working`
- Otherwise the tail of the log is scanned: last actor `assistant` →
  `awaiting-input (unverified)`; last actor `user` → `idle`
- If no `claude`/`codex` process is running at all → `idle` (closed), never
  `awaiting-input`
- Sessions untouched for more than `maxAgeHours` (default 24) are ignored

These heuristics work against undocumented local log formats and may need
updating when the CLIs change their formats.

## Notes / future

- The `result` payload is stable structured data (`summary`, `providers`,
  `agents[]`) — intended as the data source for a real always-on widget later
  (Stream Deck / tray / web dashboard, see roadmap).
- Possible next providers: Claude Code web sessions (when an API exists),
  Azure DevOps-hosted agents, Jules, Devin.
