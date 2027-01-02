# ADR-0015: Control Center: a Hub with Clients, in This Monorepo

**Status:** Accepted  
**Date:** 2026-12-24  
**Deciders:** Michał + Claude  
**Tags:** architecture, hub, repo-structure, security

## Context

m-control is growing from a CLI that runs tools into a personal control center
([ROADMAP §1](../ROADMAP.md#1-goal)). The core need is to see which AI agent session is
waiting, on up to three screens, and to be told when nobody is looking at one.

[ADR-0009](0009-repository-topology-and-personal-work-split.md) (then Proposed) planned an agent
dashboard and a notification center as Electron apps, each in its own private repo.
[ADR-0010](0010-tool-kinds-task-app-artifact.md) (then Proposed) planned a manifest `kind: "app"` and an
`AppLauncher` to start them. Since then:

- The market research decided to build, not fork (D-16), with the first version on one
  machine (D-01).
- The approved [design](../design/README.md) is one web UI for every screen. Nothing in it
  needs Electron.
- The hub, the dashboard and the CLI share one set of data shapes, and those will change
  often while they are being built.

The module boundaries (B-017), the specs (B-013) and the hub itself (B-104) build on this.

## Decision

**One resident hub does the work. The dashboard and the CLI are its clients. All three live in
this monorepo.**

1. **The hub** (`apps/hub`) is one installed, long-running process per machine. It observes agents,
   owns the sessions it starts, keeps the attention list, schedules reminders, and serves the API
   and the built dashboard. A development hub runs next to it with its own port and state.
2. **The dashboard** (`apps/dashboard`) is a web UI that knows only the API.
3. **The CLI** (`apps/mctl`) needs no hub for anything it does today. `mctl agents` asks the hub
   when it runs and scans by itself when it does not. A new command that needs the hub, such as
   `mctl todo add`, fails while the hub is off: exit code 1 and the command that starts it. It
   never starts the hub itself. The hub starts at logon (B-108), so being off means that it was
   stopped or has crashed.
4. **The hub and the dashboard are not tools.** They have no manifest, and discovery does not see
   them. `ProcessRunner` and Tool Protocol v1 stay as they are, and the hub runs tools through
   `core`.
5. **Apps outside the control center keep their own repo**, such as the teleprompter in ADR-0009.
   They share no contracts with the hub.
6. **The principles in [ROADMAP §2](../ROADMAP.md#2-principles)** apply to all of it. Breaking one
   needs an ADR.

The layout and the import rules are in [ROADMAP §3](../ROADMAP.md#3-target-architecture), and B-017
enforces them. The rules that are easy to get wrong:

- **Agent observers are a package, agent drivers are not.** `packages/agents` finds sessions and
  derives their status. The hub and the CLI both import it, so both judge a session by the same
  rules. Drivers live in the hub, because only the hub may write to a session. This also keeps the
  agent SDKs, which ship binaries, out of the CLI's single-file bundle.
- **`packages/agents` may use Node built-ins** (files, processes, `node:sqlite`), call cloud APIs,
  and import `core` for its errors. It may not use native addons or agent SDKs, and it opens no
  port.
- **`mctl hub start` starts the hub as a process and never imports it.** It finds the hub relative
  to its own file, as it finds `tools/` in a checkout today. So a checkout starts its own hub, and
  an installed copy starts the one of its own version. It never searches the config or the current
  directory, and never falls back to another copy. B-025 has to install the two side by side.
- **`mctl hub hooks install` runs in the CLI**, with the hub running or not, and only there. Hooks
  are commands that agents run. With no route for them in the API, a stolen credential with a weaker
  scope than `control` cannot plant one. With `control` it still can, by starting an agent that
  writes hooks itself. What is written for each agent is code in `packages/agents`, next to that
  agent's observer. The hook script itself imports nothing from the monorepo.
- **Tools still import nothing, so a provider needs no schema at run time.** The hub checks every
  result against `packages/contracts`. For the author, the scaffolder (B-402) puts the generated
  JSON Schema and an example next to the provider, in any language and any repo, and
  `mctl provider test` checks it.
- **`core` keeps its own contracts**: Tool Protocol, manifest and config v1. `packages/contracts`
  holds those of the hub, its events and the capabilities. It imports only `zod`, because it also
  runs in the browser.

**Trust.** No request is trusted because it comes from loopback. The dashboard, the CLI and the
hooks are each a client with a credential and scopes. A hook gets a scope of its own, `ingest`: it
can report events and wait for the answer to its own request, nothing else. Credentials protect
the hub against websites and other devices, not against a process of the same user: an agent with a
shell can read what the user can read. The credentials in the config,
and those that the hub reads from an agent's files, are another matter: the hub uses them, but never
copies or syncs them, and never sends them to a client, another device or another hub
([ADR-0009](0009-repository-topology-and-personal-work-split.md), rule 4).

> **Note, 2026-12-28 (B-104):** `mctl hub stop` and `mctl hub status` do not use the API but a channel
> of the operating system: a named pipe on Windows, a socket file on Linux. So they have no
> credential. Only the user's own account, and an administrator, can send a command, and there are
> two: ask what runs, and stop it. Everything else goes through the API, with a credential.
> D-06 is decided: Hono.

> **Note, 2026-12-29 (B-114):** a credential travels in `Authorization: Bearer`, never in a cookie or an
> address: a browser sends a cookie to every program on `127.0.0.1`, whatever its port. Whoever may use
> the local channel gets a first credential without having one: the CLI its own, with `status` and
> `content`, never `approve` or `control`; a browser a one-time code that it trades. The hub keeps
> digests of the credentials in `devices.json`. Shared settings are in the store of the hub, a
> screen's own in its browser, and the hub never writes `config.json`. The reasons are in the design
> of the archived change `b-114-access-and-settings`.

> **Note, 2026-12-29 (B-115):** the event stream is a WebSocket, through `ws` and the adapter of Hono. A
> browser cannot send `Authorization` there, so the credential is in the first message, and nothing is
> sent before it. The hub decides for each device and each change what it sees, and sends no sign of
> the rest. The changes are in memory only: every start begins a new history, and a client that the hub
> is not sure about gets a snapshot. The transport is one adapter, `stream-ws.ts`; a remote one is a
> second one. The reasons are in the design of the archived change `b-115-event-stream`.

> **Note, 2027-01-02 (B-202):** a hook reaches the hub through one program of ours and in no other way, also for an agent
> that could send HTTP by itself: its settings file would hold the credential, and it would post the whole payload to
> whoever has the port. The program gets the credential over the local channel for each event. It has the scope `ingest`
> alone, ends with the hub and is in no file, so it is no device that could be listed or removed. What a hook reports is
> no action: the hub keeps nothing of it, and writes no record.

> **Note, 2026-12-29 (B-118):** while no hub runs, another user of the computer can take the names of its
> channel. So the hub writes a random proof into its record `hub.json`, new at each start, and sends it with
> every answer, and `mctl` believes no answer without it. A program that says nothing can still look like a
> hub that hangs on Windows: the spec `cli` names that limit. There is no exception for a hub from before
> the proof. While somebody else has the names, no hub starts. Names that nobody can work out would change
> that, but an older `mctl` could then not stop a newer hub. The reasons are in the design of the archived
> change `b-118-trusted-hub`.

> **Note, 2026-12-29 (B-119):** D-09 is decided: the hub keeps its data in one SQLite file, `hub.db`, with
> `node:sqlite` ([ADR-0018](0018-the-hub-keeps-its-data-in-one-sqlite-file-with-node-sqlite.md)). A device that is added is
> in its audit. What was wrong at a start of the hub is in the first message of the event stream, for a device with
> `admin`, so that nobody has to ask for it.

> **Note, 2027-01-01 (B-108):** "the hub starts at logon" is true on Windows, and only once the user has run `mctl autostart on`. The program that Windows
> starts then (`apps/kiosk`, [ADR-0020](0020-a-window-that-covers-one-screen-and-takes-no-keyboard.md)) also starts the hub again after a crash. The CLI
> still never starts it by itself.

> **Note, 2027-01-01 (B-208):** the hub reads the user config, once at its start, for the config folders of the agents and the
> words of the user for them. It still never writes it. A config that it cannot use does not stop it: it says so. The reasons are in
> the design of the archived change `b-208-profiles-per-agent`.

**Ready for other devices.** B-104 builds the seams in
[ROADMAP §3](../ROADMAP.md#ready-for-trusted-devices): device identity, scopes, sensitivity, a
resumable event stream, idempotent and audited actions, and a transport behind an interface.
Pairing and remote access wait for Phase 7.

**Left open here:** HTTP framework (D-06), storage (D-09), where settings live, how a client
gets its credential and which scopes the CLI gets (B-104), installation (D-12, B-025), frontend
(D-05, B-103), drivers (D-07, B-301).

## Consequences

### Positive
- ✅ A change to a shared data shape is one commit, checked by one `verify`
- ✅ Status, alerts and reminders work with no window open, and all screens agree
- ✅ One process owns a session, so two screens cannot write to it at once
- ✅ Existing tools and device profiles do not change
- ✅ No `AppLauncher` and no app lifecycle in `core`

### Negative
- ❌ A process that runs all day has to be started, updated, watched and secured. It can start
  agents, so a hole in its API means code execution.
- ❌ `mctl agents` has two paths, hub and local scan, and both need tests
- ❌ The hub, the dashboard and the CLI are released together, under one tag (ADR-0012)
- ❌ `verify` and CI grow with the UI and its tests (budget in ROADMAP §7.5)
- ❌ A command that fails because the hub is off is easy to miss on a Stream Deck key, so quick
  capture has to make it visible (B-405)
- ❌ The seams cost work now, for devices that may never come

### Neutral
- ⚪ `packages/contracts`, the dashboard and the hub's `domain` may not import `core`, so they cannot
  use its error classes

## Alternatives Considered

### Option A: Separate repos for the apps (ADR-0009 as first proposed)

**Pros:** each app has its own release rhythm and CI budget; the tools repo stays small.

**Cons:** the shared contracts become a published, versioned package; one change needs commits in
two or three repos, which ADR-0009 lists as a cost itself; CI across repos needs its own token.

**Why rejected:** the reasons for the split were Electron builds, which bloat clones and use up the
Actions minutes of private repos. There is no Electron app now, and this repo is public.

### Option B: One desktop app that does everything, no hub

**Pros:** no API, no port and no credentials, so much less to secure; nothing runs in the
background.

**Cons:** closing the window stops alerts and reminders. A second screen needs a second copy, with
its own scan, its own alerts and its own settings. The CLI cannot read its state. A phone or tablet
would need the server after all.

**Why rejected:** being told without looking, on several screens, is the core need. This would be
the better choice for one window on one screen.

## Related Decisions

- **Supersedes in part:** [ADR-0009](0009-repository-topology-and-personal-work-split.md): own repos
  for the agent dashboard and the notification center. The split into generic, personal and client
  material stays, and ADR-0009 is now Accepted with it.
- **Supersedes in part:** [ADR-0010](0010-tool-kinds-task-app-artifact.md): `kind: "app"` and
  `AppLauncher` as the way to run them. ADR-0010 is now Accepted without them: nothing else needs the
  kind.
- **Depends on:** [ADR-0007](0007-config-driven-tool-discovery.md) (tools roots, open config)
- **Related to:** [ADR-0002](0002-monorepo-workspaces.md),
  [ADR-0004](0004-cli-distribution-strategy.md), [ADR-0012](0012-trunk-based-on-main.md)
- **Evidence for D-16:** [market research](../research/2026-12-22-market-research.md)
