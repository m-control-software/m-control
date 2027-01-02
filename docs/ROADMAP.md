# m-control Roadmap: the Control Center

**Status:** The plan in force since 2026-12-21. Decisions that are still open are in §5.
**Scope:** turning m-control from a CLI tool runner into a personal developer
control center: a resident hub plus a touch-friendly dashboard, with the CLI
kept as an independent client.

Where things live, so each fact has one home:

| Question | Home |
|----------|------|
| Why we decided something | [adr/](adr/) |
| What the system does (behaviour) | [../openspec/specs/](../openspec/specs/) |
| What is being worked on, in what order, with what status | [../BACKLOG.md](../BACKLOG.md), the only place status is kept |
| Phases, target architecture, open decisions | this file |
| How to work in the repo | [../AGENTS.md](../AGENTS.md) |

---

## 1. Goal

One portable control center for one developer's working day. In priority
order:

1. **AI agent sessions.** See every running Claude Code, GitHub Copilot,
   Grok Build (formerly Cursor) and Codex session, know at a glance which one
   needs me, get notified, and steer it without hunting for its window.
2. **Todos and reminders** that are impossible to miss.
3. **The day's plan**: an opt-in checklist fed by whatever produces it.
4. **Pull requests and work items** that wait on me, with one-tap agent actions.
5. **Personal tools** (opt-in), such as the YouTube downloader.

It is used on three kinds of screen: a Corsair Xeneon Edge (14.5", 2560×720,
32:9, five-point touch) where agent status is the whole point; a 16:9 desktop;
and a 21:9 ultrawide. Tablet, phone and other computers come in Phase 7.

**The core problem:** today, finding out which agent is waiting for input or a
decision means cycling through many windows. If the dashboard solves only
this, it has paid for itself. Everything else is built on top.

It is a personal tool, not a product. It must survive a change of employer:
generic code lives here, personal material in `m-control-personal`, and
client-owned material stays in the client's own directories (ADR-0009, three
buckets). [VISION.md](VISION.md) says why it exists and what it will never be.

---

## 2. Principles

These apply to every phase. A change that breaks one needs an ADR.

1. **The CLI stays independent.** `mctl` and every existing tool keep working
   with no hub running. Tool Protocol v1, manifest v1 and config v1 only ever
   change additively. Stream Deck and MX Master profiles, and the client
   packs on the work machine, must not regress (Phase 0 baselines prove it).
2. **One writer per session.** The dashboard writes only to sessions it owns.
   A session running in someone else's terminal or IDE is observed. It
   becomes writable only through a channel the agent offers for that purpose
   (a permission hook), or after its own process has ended (resume).
3. **Honest status.** Every status records its source and whether it is
   verified (hook, protocol or API) or inferred (log heuristics), the way
   `agent-status` already marks `verified`. A failed source is shown as
   failed, never as "nothing new". Stale is not idle.
4. **Attention is one concept.** Anything that needs the user (an agent
   waiting for input, a permission prompt, a review request, a due reminder)
   becomes an `AttentionItem` in one "Needs me" lane. It uses one priority
   model and one escalation policy, whatever its source.
5. **Capability flags, not the lowest common denominator.** Each agent
   driver and each data provider declares what it can do: spawn, interrupt,
   approve, attach images, mark done. The UI adapts to those flags instead of
   pretending every source is equal.
6. **Contracts first.** Schemas in `packages/contracts` (zod) are the single
   source of truth for the hub, its events and the capabilities. TypeScript
   types and JSON Schema are generated from them, so the hub, the dashboard,
   polyglot providers and tests all validate against the same definitions.
   Tool Protocol, manifest and config stay in `packages/core`.
7. **Local by default, nothing exposed inbound.** The hub can spawn agents,
   which amounts to code execution. It binds to loopback, requires a
   credential, and checks `Origin` and `Host` to block CSRF and DNS rebinding
   from websites open in the same browser. Being on loopback is never by itself
   a reason to trust a request, because remote devices come later (D-14).
8. **Minimal client data.** The hub stores metadata (ids, status, timestamps,
   counts). Transcripts are read on demand from the agent's own storage,
   never copied into hub storage.
9. **Design first.** The visual language is agreed before screens are built.
   Tokens are the only source of colour, spacing, radius and motion.
10. **Moderation.** Every quality gate states its cost and the failure it
    prevents, and the PR pipeline has a time budget (§7.5).
11. **Bulkheads.** Every source (agent, provider, foreign database) runs
    isolated with its own time limit. One that hangs is shown as failed and
    never blinds the others.
12. **Stay out of the agent's way.** A hook does no lookups, starts no extra
    processes, and gives up fast when the hub is down. Starting PowerShell
    alone took 3.5–5.4 s on the work machine.
13. **Installed is not checked out.** What runs all day is a versioned install.
    Development happens in the checkout, with its own port and state.

---

## 3. Target architecture

The decision and its reasons are in [ADR-0015](adr/0015-control-center-a-hub-with-clients-in-this-monorepo.md).
This section keeps the detail.

```
 session files, hooks    agent SDKs / ACP      cloud APIs        provider tools
 Claude, Copilot,        Claude, Copilot,      Grok Build cloud, (Tool Protocol v1,
 Grok Build, Codex       Codex, Grok Build     Copilot tasks     op-based)
        │                       │                    │                 │
        ▼                       ▼                    ▼                 ▼
 ┌────────────────────────────── apps/hub (daemon) ─────────────────────────────┐
 │ ingest ─► session store ─► status machine ─► attention engine ─► notifier   │
 │ drivers (managed sessions)   provider supervisor   scheduler (reminders)    │
 │ HTTP + WebSocket API (device identity, scopes)  node:sqlite (metadata only)  │
 └──────────────────────────────────────────────────────────────────────────────┘
        ▲ REST + WS (packages/contracts)                    ▲ hub client
 apps/dashboard (web UI: Xeneon strip, desktop,      apps/mctl (CLI; core features
 ultrawide; PWA; later mobile)                       never need the hub)
```

### Monorepo layout (target)

| Path | Role | Exists |
|------|------|--------|
| `packages/core` | Tool runtime: discovery, config, runner, events. Unchanged contracts. | yes |
| `packages/contracts` | zod schemas: hub API, WS events, `AgentSession`, `AttentionItem`, capability contracts. Exports TS types and JSON Schema. | yes, with the core of a session; `AttentionItem` comes with B-209, capabilities with B-401 |
| `packages/agents` | Agent observers (Claude, Copilot, Grok Build, Codex), the status derived from them, and what the hook installer writes for each agent. Pure TS, opens no port. | yes, with the session model (B-201), the reader of Claude's session files (B-109) and of the end of its logs (B-203) |
| `packages/tokens` | The design as data: colours, type, sizes, motion, fonts, and what each session status looks like. Its build makes the CSS from it, because a later client, such as a watch, cannot read CSS. | yes |
| `apps/hub` | The daemon. Hexagonal: `domain/` (pure), `app/` (use cases), `adapters/` (http, ws, sqlite, notifications, drivers, and one that runs the observers of `packages/agents`), and an entry point. Also serves the built dashboard. | yes, with its health (B-104), also in an installed version (B-116), with devices and scopes (B-114), with the event stream (B-115) and with the page of the dashboard (B-105), with its store (B-119) and with the sessions of Claude Code (B-109) |
| `apps/dashboard` | The web UI. | yes: it signs a browser in (B-105), has its shell (B-124), follows the stream (B-123) and has a tile for each session (B-125) |
| `apps/mctl` | The CLI. Gains `hub`, `agents`, `todo`, `provider` commands. | yes |
| `apps/kiosk` | Looks after the hub from the logon on, and is the window for a screen such as the Xeneon, on Windows (B-108, ADR-0020): C#, compiled by the compiler of Windows, so no npm package. It reaches the hub through `mctl` only. | yes |
| `apps/<client>` | A client that needs its own build, such as the Stream Deck plugin (B-601). Talks to the hub only through its API. | when needed |
| `tools/**` | Tool processes. Providers are tools that declare `provides`. | yes |
| `openspec/` | Canonical specs and change proposals. | yes |

Where agent code goes:

- **What only reads an agent is `packages/agents`**: its files, processes and cloud
  lists, so also the transcript preview (B-211) and the skills catalog (B-310). **What
  writes to a session is `apps/hub`.** Hook settings are not a session: that code is in
  `packages/agents`, and only the CLI runs it.
- **Two copies of the Claude reader exist on purpose.** B-109 has ported
  `tools/agents/agent-status/lib/claude-sessions.js` into `packages/agents`, onto the session
  model that was there. A tool imports nothing from the monorepo, so `agent-status` keeps
  its own copy until B-213 retires it.

### Dependency rules (enforced by dependency-cruiser in `pnpm verify`, B-017)

For product code. Tests, and the config files of tools at the top of a workspace
(`eslint.config.mjs`), may also import `test-support`, development packages and Node
built-ins.

| Module | May import |
|--------|------------|
| `packages/contracts` | `zod` only, no Node built-ins: it also runs in the browser |
| `packages/core` | node built-ins only (as today) |
| `packages/agents` | `contracts`, `core`, Node built-ins (also `node:sqlite`); no agent SDKs, no native addons |
| `packages/tokens` | nothing, no Node built-ins either: it also runs in the browser |
| `apps/hub` | `core`, `contracts`, `agents`. Only its adapters and entry point may also use Node built-ins and third-party packages, agent SDKs among them; `domain` and `app` may not. `domain` imports nothing outside `domain` and `contracts`. Of the hub, `app` imports only `domain`, never an adapter: the adapters use the use cases, not the other way round. `node:sqlite` only in `adapters/store/` |
| `apps/dashboard` | `contracts`, `tokens` and its UI packages, never `hub`, `agents` or `core` |
| `apps/mctl` | `core`, `contracts`, `agents`, Node built-ins; never `hub`, which it starts as a process |
| `apps/hook` | Node built-ins only: an agent runs it on every event, by itself |
| `apps/<client>` | `contracts`, `tokens` and what its platform needs, never `hub`, `agents` or `core` |
| `tools/**`, agent hook scripts | nothing from the monorepo (process boundary, as today) |

### Key models (sketch; the specs own the final shape)

- **AgentSession** (its core is in the spec `hub-api` since B-113, with a few other names; the rest
  comes with the items that need it): `id`, `hubId`, `agent` (claude | copilot | grok-build |
  codex | …), `surface` (cli | ide | cloud), `control` (managed | observed |
  cloud), `profile` (the label of its config dir), `cwd`, `repo`, `branch`,
  `worktree`, `title`, `status` (starting | working | awaiting-permission |
  awaiting-input | idle | done | failed | stale | ended | unknown), `statusSince`,
  `statusSource`, `verified`, `observedAt`, `pendingRequests[]` (each with its own
  id and kind), `links[]`, `capabilities`, `sensitivity`. `hubId` is there from day one so that one dashboard can show
  several machines' hubs later (B-706).
- **AttentionItem**: `id`, `source`, `kind` (agent-input | agent-permission |
  agent-done | agent-failed | review-request | reminder | custom), `severity`
  (critical | high | normal | low), `title`, `why`, `actions[]` (approve,
  deny, reply, open, snooze, done), `createdAt`, `dueAt?`, `ackAt?`.
- **Capability → Provider → Widget.** A *capability* is a versioned contract
  in `contracts` (for example `todo@1`: `list`, `create`, `markDone`,
  `snooze`, `remove`). A *provider* is a tool that declares
  `provides: [{ capability, version, ops }]` and answers `{ op, args }`
  requests over Tool Protocol v1. The hub validates every result against
  the capability schema. A *widget* renders one capability and can bind one
  or more providers, for example Microsoft To Do plus a markdown file in an
  Obsidian vault. Reminders are scheduled by the hub from `remindAt`, so
  providers stay stateless.

### Ready for trusted devices

The first version runs on one machine: agents, hub and Xeneon together. A later
one adds a tablet, a phone and other computers (Phase 7). Retrofitting identity
and permissions is expensive, so the first version builds these seams and
nothing more:

The shapes that a client sees are in `packages/contracts` since B-113: device, scopes, sensitivity,
cursor and idempotency key. The audit record and the interface of the transport are not among them.
The second one is the line between `app/stream.ts` and `adapters/stream-ws.ts` of the hub since B-115, and
the first one is in the store of the hub since B-119, with the keys of the actions. No real action exists yet: B-217 or
B-209 brings the first. The hub keeps each seam from the item in the second column on. Since B-114, one gate
stands before every route: the address, the origin, the credential of a device and its scope.

| Seam | Built in | Why it matters later |
|------|----------|----------------------|
| Every request carries a **device identity**. The local dashboard is simply the first paired device. | B-114 | No code path means "local, so trusted". |
| Every route and event topic declares a **scope**: `status`, `content`, `approve`, `control`, `admin`, and `ingest` for agent hooks, which only report events and wait for the answer to their own request. A test fails when one is missing. | B-114 for routes, B-115 for topics | A phone can be given status without content or control. `control` is not a mild one: whoever controls an agent runs code as the user. |
| Every session has a **sensitivity**: `local-only`, `status-only` or `full`, set by profile, enforced in the hub. | B-115 | Client sessions can stay on the machine while private ones travel. |
| The event stream has **sequence numbers and a resume cursor**: a snapshot, then changes. The number is inside the cursor, which only the hub reads. | B-115 | Phones lose connections all the time. |
| Every action has an **idempotency key and an audit record** naming the device. | B-119 | A retried approval must not run twice. |
| The transport sits **behind an interface**, and the dashboard never assumes `localhost`. | B-115 | A remote transport is an addition, not a rewrite. |

Phase 7 adds pairing by QR code confirmed on the hub, a non-exportable key per
device, revocation, step-up confirmation for risky actions, and an
outbound-only transport.

**A condition that is not technical:** showing or controlling work sessions on
private devices sends client information off the work machine. That needs the
client's and the employer's agreement (D-15) before any of it is switched on
for work profiles. Without it, work sessions stay `local-only`.

### Agent integration matrix

Checked on 2026-12-22 against vendor docs, the source of other tools
([research](research/2026-12-22-market-research.md)) and the work machine
(B-024). Each observer and driver item re-checks its own row.

| Agent | Observe a local session | Managed (spawn and chat) | Cloud | Watch out for |
|-------|-------------------------|--------------------------|-------|---------------|
| Claude Code | The session registry `~/.claude/sessions/<pid>.json`: live sessions with `status` and `waitingFor`, read in milliseconds, no hooks needed. Terminal, VS Code and desktop-app sessions are all in it. Undocumented, so cross-check with [`claude agents --json`](https://code.claude.com/docs/en/agent-view), which is documented but took 5–15 s per call. [Hooks](https://code.claude.com/docs/en/hooks) add the kind of a wait and an approval channel where they are allowed; they go through `apps/hook`, never as an `http` hook (B-202). A `PermissionRequest` also comes when nobody is asked, and a `Stop` while a helper still waits. Transcript JSONL for preview. | Agent SDK, or ACP through `claude-agent-acp` (built on the same SDK), or the installed CLI in a hub-owned terminal. Auth is D-08. | Remote Control deep links; no public API for web sessions known | A managed policy can block user hooks, and does on the work machine; [hooks the SDK registers still run](https://code.claude.com/docs/en/settings-reference#allowmanagedhooksonly). The registry holds a credential field. |
| GitHub Copilot, CLI and VS Code | `~/.copilot/session-state/<id>/`, written by both: `inuse.<pid>.lock` (often stale) and `events.jsonl` (undocumented). [Hooks](https://docs.github.com/en/copilot/reference/hooks-reference) in `~/.copilot/hooks/*.json`; `notification` covers permission prompts and idle. | `@microsoft/copilot-sdk` 2.x (replaces the deprecated `@github/copilot-sdk`), or `copilot --acp` | Agent-tasks REST API (public preview); PRs | HTTP hooks to localhost need `COPILOT_HOOK_ALLOW_LOCALHOST=1`, and permission hooks need `https`, so use a command shim. `permissionRequest` comes before the rules of the user are checked, so it is no sign of a wait. VS Code's older local chat is not visible this way. |
| Grok Build (formerly Cursor) | Two generations side by side: Cursor (`agent`, `~/.cursor/hooks.json`, `%APPDATA%\Cursor`) and the renamed CLI (`grok`, `~/.grok/hooks/*.json`, which also reads Claude's and Cursor's hook files). IDE agents through local state (fragile, can exceed 10 GB). **Waiting** is not known for the Cursor CLI and Grok 2.x, and has to be proven for the Cursor IDE and Grok 1.x. | ACP via [`agent acp`](https://cursor.com/docs/cli/acp) or `grok agent stdio` | Cloud Agents API v1 (beta) | In ACP mode some lifecycle hooks do not fire, so managed sessions take status from ACP. Identify the harness from the payload. |
| Codex | Hooks (14 events, each trusted once in Codex) and `codex app-server` for the list. A second app-server sees history, not another server's live waits. | `codex app-server` (JSON-RPC: threads, turns, `turn/interrupt`, approval requests), or `codex-acp` | Verify | Not installed on the work machine, so test it on the home machine. Rollout files are being replaced by SQLite; do not parse them. |

---

## 4. Phases

Each phase has an exit criterion that is checked by use, not by a ticket count.
Release tags follow ADR-0012.

| Phase | Theme | Ends with | Tag |
|-------|-------|-----------|-----|
| **0** | Groundwork: safety net, repairs, hygiene, direction, SDD and quality gates | `verify` green on Ubuntu and Windows; machine baselines unchanged; docs coherent | v0.4.0 |
| **1** | Design language and walking skeleton | On the Xeneon: a live tile per running Claude session, in an approved design; hub autostarts | v0.5.0 |
| **2** | Agent observability and attention (**the core problem**) | A week of daily use without cycling windows: every running Claude, Copilot and Cursor / Grok Build session (plus Codex) is visible within ~2 s, with a correct status wherever its source can tell and `unknown` where it cannot; notifications fire | v0.6.0 |
| **3** | Managed sessions: native chat | Start, chat, attach a screenshot, interrupt and approve for Claude and Copilot from the dashboard; Codex and Grok Build at least spawn and chat | v0.7.0 |
| **4** | Extension platform: capabilities, providers, widgets | Todo/reminders and Today widgets live; at least one provider built by an agent from a plain description, passing its conformance kit | v0.8.0 |
| **5** | Work sections: PRs and work items | "Needs my review" and "mine" sections with one-tap agent actions | **v1.0.0** |
| **6** | Comfort layer: Stream Deck and Actions Ring controls, dictation, usage meter, digest, palette, suggestions | Each extra is in daily use or dropped | v1.1.0 |
| **7** | Trusted devices: tablet, phone, other computers | A paired device sees what needs me and acts within its permissions, after an independent security review | **v2.0.0** |

v0.3.0 is the state before Phase 0 (B-001). v1.0.0 is the owner's "first version": everything asked for on 2026-12-21
except what was marked for later.

The order is deliberate:

- Phase 2 comes before chat because seeing and being told is the core problem,
  and it is cheap.
- Phase 4 comes before the PR sections because those are built *on* the
  platform. Building them first would mean building them twice.
- Phases 3 and 4 do not depend on each other, so they can swap if todos and
  reminders turn out to matter more than chat.
- Design (B-101) starts alongside Phase 0, so groundwork does not hold back the
  part that takes the most rounds of review.

Per-item detail, dependencies and done-criteria are in
[../BACKLOG.md](../BACKLOG.md).

---

## 5. Decision register

Open decisions block the items listed. Each one becomes an ADR when it is
decided, and its row then starts with **Decided**, which `pnpm backlog` reads.
"Rec." is the current recommendation.

| ID | Decision | Rec. | Blocks |
|----|----------|------|--------|
| D-01 | **Topology.** Which machine drives the Xeneon, and do agents run on another machine? | **Decided 2026-12-21:** one machine for the first version (the work laptop runs agents, hub and Xeneon). Several devices and hubs follow in Phase 7, so the seams in §3 are built now. | — |
| D-02 | Node version | **Decided 2026-12-22:** 24 LTS (supported until 2028-04). It is what the work machine already runs, and its system Node is shared with client work. 26 when a machine needs it. | B-005 |
| D-03 | Package manager | **Decided 2026-12-22:** pnpm: strict dependencies (no phantom imports), blocked install scripts and a minimum release age, workspace filters. Yarn 1 is frozen. Migrate *before* the frontend lands. | B-007 |
| D-04 | Task orchestrator (Nx, Turborepo) | None for now; pnpm filters plus `verify`. Revisit only if the CI budget is breached. | — |
| D-05 | Frontend stack | **Decided 2026-12-28:** Angular, with a drag of our own and tokens in CSS variables. A spike built the same slice in Angular and in React. It was close: stability leans to Angular, flexibility a little to React, and a tie goes to the stack that the owner knows ([ADR-0017](adr/0017-angular-for-the-dashboard-with-a-drag-of-our-own.md)). | B-103 |
| D-06 | Hub HTTP framework | **Decided 2026-12-28:** Hono, pinned, behind one adapter (`apps/hub/src/adapters/api.ts`). A trial with the same routes in both needed about the same glue. Bundled, Hono was 212 kB in one file with 3 packages, Fastify 896 kB in two files with 49. The routes and the OpenAPI file come from the contracts. | B-104 |
| D-07 | Managed-session driver strategy | Native first for Codex (`app-server`) and Copilot (SDK), ACP for Grok Build; Claude through the Agent SDK once D-08 is settled. Changed on 2026-12-22: the projects that drive several agents use native drivers for Claude and Codex, and are split on Copilot. The agent's own CLI in a hub-owned terminal is the fallback that works for all of them. The spike still decides. | B-301 |
| D-08 | Claude managed-session auth | Open. The [Agent SDK docs](https://code.claude.com/docs/en/agent-sdk/overview) do not allow third-party developers to offer claude.ai login or its rate limits in their products without prior approval, and point to API keys. They do not address a personal tool used only by its author, so check with Anthropic or use an API key. The ACP adapter uses the same SDK; the installed CLI in a terminal does not. At work the client's policy applies too. | B-303 |
| D-09 | Hub storage | **Decided 2026-12-29:** one SQLite file, `hub.db`, with `node:sqlite`: part of Node, so no package and no native build, and the hub stays one file. Only `apps/hub/src/adapters/store/` knows it, so another driver can open the same file ([ADR-0018](adr/0018-the-hub-keeps-its-data-in-one-sqlite-file-with-node-sqlite.md)). | B-119 |
| D-10 | Provider execution model | Tool Protocol v1, one op per run (stateless, polyglot, reuses the runner and conformance tests). Long-running JSON-RPC providers only if a real case needs them. | B-401 |
| D-11 | Notification channels | PWA Notification API for normal toasts; a native persistent toast (Windows "reminder" type, looping sound) plus a Xeneon takeover for critical items. No approve button in a toast. Spike. | B-210 |
| D-12 | Installation | **Decided 2026-12-25:** one folder per version under `~/.m-control/app/`, named after the release and the commit. `current.json` names the current one, launchers with a fixed path run it, and `mctl rollback` goes back. A development hub keeps its state in `~/.m-control/state-dev` and has its own port ([ADR-0016](adr/0016-versioned-install-separate-from-the-checkout.md)). | B-104 |
| D-13 | SDD framework | **Decided 2026-12-21:** OpenSpec, core profile. Borrow two habits from obra/superpowers (test-first, and a spec-then-quality review for L items) rather than installing it whole. | B-013 |
| D-14 | Remote transport | Outbound only, never an open inbound port. Either a private network (WireGuard or Tailscale, if IT allows it on the work laptop) or an end-to-end encrypted relay. Decided with a threat model. | B-702 |
| D-15 | **Permission to use work data remotely.** Do the client and the employer allow work-session status, content or control on private devices? | Ask before Phase 7. Until there is a clear yes, work profiles are `local-only`. | B-701, B-702 |
| D-16 | **Build, fork or adopt.** Is an existing project a better base for the hub, or for parts of it? | **Decided 2026-12-22:** build the hub, the widget platform and the Xeneon UI; reuse small MIT and Apache parts for session detection, the kiosk window, toasts and pairing. Four independent reports agree ([research](research/2026-12-22-market-research.md)). Seshboard is the closest base, but has one author, no Cursor or Grok support and no touch layout. | — |
| D-17 | **The window that covers one screen, such as the Xeneon, and what starts the hub at logon.** A tap in a browser takes the keyboard (O-6), so the window is the first compiled Windows program here: who builds it, who trusts it, and what runs at every logon. | **Decided 2027-01-01** ([ADR-0020](adr/0020-a-window-that-covers-one-screen-and-takes-no-keyboard.md)): a small window of our own with WebView2, compiled on the machine by the compiler of Windows, started from the Run key once the user turns that on, and it starts the hub. Any screen that the user names; the hub at logon does not need the window. On the company laptop first. | B-108 |

---

## 6. Requirements map

How the owner's requirements of 2026-12-21 map to backlog items.

| Requirement | Items |
|-------------|-------|
| List and preview Claude / Grok Build (Cursor) / Copilot / Codex agents | B-203, B-205, B-204, B-206, B-211 |
| Claude, Grok Build and Copilot first; Codex if cheap | Codex observe is cheap, so it is in Phase 2 (B-206); Codex managed in B-305 |
| Spawn sessions with a native chat: attachments, screenshots, links, live view, interrupt | B-301 to B-308 |
| Prompt autocomplete suggestions (v2) | B-607 |
| See and, where possible, interact with sessions started elsewhere (read-only is acceptable) | B-211, B-214, B-309, B-311 |
| Per-session status and notifications (the core problem) | B-201, B-209, B-210 |
| Cloud agents | B-207 (observe); I-07 (managed cloud chat) |
| Responsive; Xeneon strip shows status first; 16:9 and 21:9 too | B-101, B-105, B-107 |
| Touch, drag and drop | B-103, B-212, B-403 |
| Aesthetic, one visual convention from the start, light and dark | B-101, B-102 |
| Mobile and other devices later, trusted devices, security first | Phase 7, D-14, D-15; seams in B-113 to B-115 and B-119 |
| Extras accepted 2026-12-21: Stream Deck, Actions Ring, dictation, phone push, limits, digest, palette | B-601 to B-606, B-701 |
| Skills and commands catalog, clickable | B-310 |
| Todo and reminders that cannot be missed | B-405, B-210 |
| Configurable tiles with clear contracts, wired by an agent from a description | B-401 to B-404 |
| Today flow, opt-in, separate from todos | B-406 |
| Personal tools behind a feature flag | B-407 |
| My PRs and work items with actions; PRs needing my attention | B-501 to B-504, B-506 |
| Agents needing attention as their own section or filter | B-209 |
| Tiles, not lists | B-212 |
| Test pyramid, mutation testing (Stryker) | B-016, B-018 |
| Clean code, enforced module boundaries | B-017 |
| Spec-driven (OpenSpec); docs kept current from canonical specs | B-013, B-015 |
| Agent-first repo | B-012, B-014, B-106, B-107 |
| Moderation: CI and delivery cost must not grow without bound | B-019, §7.5 |
| Repo-level markdown backlog | [../BACKLOG.md](../BACKLOG.md) |

---

## 7. Engineering system

### 7.1 Spec-driven development

- **ADR = why, OpenSpec = what, BACKLOG = when.** Each fact lives in one of
  them and the others link to it.
- **OpenSpec is required only for a behaviour change.** A refactor, a typo,
  a dependency bump or a test-only change is a plain commit. This rule keeps
  the process light.
- Flow for a behaviour change: pick the next `todo` item →
  `/openspec-propose b-NNN-<slug>` → review the proposal (a human gate for M and
  L items) → `/openspec-apply-change` test-first → `/openspec-archive-change`
  (merges the delta specs into `openspec/specs/`) → `pnpm verify` → merge → mark
  the item `done`.
- B-013 seeds baseline specs for what already exists: Tool Protocol v1,
  manifest, config, discovery, CLI surface. From then on, every change is a
  delta against real behaviour.
- **Docs stay current** because architecture docs link to specs instead of
  restating them, and `openspec validate --strict` runs in `verify`. No
  generated docs site in v1.

### 7.2 Tests

| Level | Share | Tool | Covers | PR budget |
|-------|-------|------|--------|-----------|
| Unit | most | Vitest; temporary files are allowed | Domain logic: status machine, attention scoring, escalation, schema validation, parsers, view-model state | seconds |
| Integration | some | Vitest with real processes, and the hub in-process over HTTP/WS | Hook ingest, drivers against **golden fixtures** (recorded and scrubbed hook payloads and protocol transcripts), provider conformance | < 4 min on Ubuntu (134 to 175 s on 2026-12-31), < 3 min for each half on Windows |
| E2E | few | Playwright on the dashboard plus a **demo hub** (`mctl hub start --demo`), where a test sets each frame with `showDemo()` of core | Key journeys at 2560×720, 1920×1080 and 3440×1440, touch emulation, light and dark; screenshot baselines (Linux only) when something is worth their upkeep, none so far | < 3 min, the whole set on every PR (§7.5) |
| Mutation | domain only | StrykerJS with the Vitest runner (`pnpm mutation`), once for each part with a score of its own | `core` without the runner, and `agents` in two halves; later `contracts`, `hub/domain` | < 3 min for `core` (54 to 80 s on 2027-01-02) and < 10 min for each half of `agents` (4.6 to 9.9 min for the same code, by how fast the runner is), side by side, when a PR changes one of them |

What makes a test unit or integration, and where each kind and the golden fixtures
go: `docs/ai/CODING-GUIDELINES.md` → "Tests".

Mutation thresholds start at the first measured score minus 5 points and
only ratchet up. Templates and pure layout are excluded from mutation;
mutation testing there yields noise.

### 7.3 Boundaries and clean code

- dependency-cruiser enforces the table in §3 and the hexagonal folders inside
  `apps/hub`. It runs in seconds.
- ESLint 10 flat config (B-006) plus the existing rules: the error hierarchy,
  no `console` in libraries, no hardcoded paths.
- Small modules with one owner each. A new public export goes through the
  package's `index.ts`, as `core` already requires.

### 7.4 Agent-first

The repo already follows "script, then check, then rule" (`AGENTS.md`). On top:

- **Context budget.** The root `AGENTS.md` stays short. Package-specific
  rules are in nested `AGENTS.md` files, which agents load only where they
  work. A new package brings its own.
- **Demo mode** (B-106). `mctl hub start --demo` is a second hub with made-up
  sessions, the same in every run. So agents can build and test the UI
  without real agents, accounts or network.
- **Golden fixtures** do the same for the drivers and observers. The registry and the end of the logs
  of Claude Code are recorded once, for B-109 and B-203, with the script of B-133. For the rest, the first
  item that reads a recording makes it: B-302 the transcripts. What the hooks of Claude Code say is recorded since B-202, with the same script. Nobody writes
  one by hand and calls it recorded.
- **`pnpm ui:shot`** (B-107) writes screenshots of a demo scene at the three viewports in
  both themes, so an agent can *see* what it built before saying it is done.
- **Conformance kits** for capabilities. "Done" for a provider is a passing
  kit, not an agent's opinion.
- **Right-sized items.** One OpenSpec change is about one agent session (S).
  An L item is split before it starts.
- **Skills drive procedures.** New: `wire-provider` (B-404). The existing
  ones have OpenSpec steps (B-015).
- **Roles keep sessions small.** One orchestrator session holds the plan, hands
  out prompts, verifies and merges. Implementer and fixer sessions each hold
  one item. A verifier starts fresh, so nobody grades their own work. Roles are
  skills, because every assistant we use loads them, locally and in the cloud;
  the state lives in `BACKLOG.md` and git, so any session can be replaced.

### 7.5 Moderation: the CI budget

- **The budget of a pull request is 10 minutes** for each job, and it is the
  `timeout-minutes` of the job. One that takes longer is stopped and its check does not
  pass; GitHub shows it as cancelled. Ubuntu and Windows run in full on every pull
  request, whatever it changes, because Windows is the main platform.
- **Windows is divided over five runners** (B-117, B-131, B-142): the integration tests in three
  parts, the three smokes that open windows on the real screen, and every other step. In one job it took 293 to 442 s. With the tests in two halves the
  slower one took 203 s as the median of 126 runs and up to 260 s, because Vitest divides the files
  and not their seconds. In three parts they took 131 to 146 s in the first run. `Windows, checks`
  was stopped at its 600 s when its steps took 552 s. Without those smokes it took 391 s, and
  `Windows, desktop` 212 s, of which an install and a build of its own are a part. More workers on one runner were no way
  out: not faster, and tests failed (measured in #51).
- **Ubuntu is divided over three runners** (B-132, B-131): the integration tests in two halves,
  and every other step. In one job it took 297 to 447 s. With one runner for the tests, these took
  164 to 235 s in 39 runs, and up to 258 s when B-133 had brought more of them. The other
  steps take 197 to 320 s.
- **When a test job passes 4 minutes, on either system,** give its tests one more shard: a new
  entry in `.github/workflows/ci.yml`, and new `--shard` numbers in those that are there.
- **There is no nightly run** (the owner, 2026-12-31): nobody would see it fail, and the whole
  e2e set takes 12 s and runs on every pull request.
- Mutation testing runs on PRs that change a mutated package, in a workflow of its
  own, and always in full, with a job for each part, side by side. An incremental mode
  and a weekly full run come when one of them takes more than 3 minutes.
- `verify` prints per-step timings. The commit message of a new gate gives its cost
  in seconds and the failure it prevents.
- **A gate review every three months** (O-13 in `BACKLOG.md`, which has the date of the
  next one). A gate that has caught nothing since the last review and costs more than a
  minute is removed, or runs only when the files that it checks change.
- **No orchestrator** (Nx or Turborepo) until the budget is actually breached
  (D-04).

---

## 8. Risks

| Risk | Mitigation |
|------|------------|
| Agent internals change under us (the Cursor → Grok Build rename moved binaries and paths within a week) | Isolated drivers and observers; golden fixtures; the `verified` flag; a broken source shows as failed, not empty |
| Local session formats are undocumented (Copilot `events.jsonl`, Codex rollouts, IDE state databases) | Prefer hooks and official SDKs/ACP; treat file parsing as a fallback marked unverified |
| Managed policy on the work machine blocks hooks, HTTP hooks or agent view | B-024 checks before the design depends on them; every agent has a source that needs no hooks |
| Client data reaches a private device | `sensitivity` enforced in the hub; work profiles `local-only` until D-15 is a clear yes; push messages carry no content |
| The hub is developed by the agents it watches | Installed copy separate from the checkout (B-025) |
| Terms of use for driving a subscription from our own UI | D-08 is settled before the Claude driver ships; auth is configurable per profile |
| The hub becomes a local remote-code-execution hole | Loopback only, device credentials and scopes, `Origin`/`Host` checks, no CORS wildcard, an audit log of every action taken on an agent |
| Someone already built most of it | B-029 looks at the market and its code before the hub is written (D-16) |
| Scope creep | Phases with exit criteria; anything new enters as an `idea` item |
| Regressions in device profiles and client packs | Phase 0 baselines and compare runs on the work machine; core contracts change additively only |
| Claude hooks that were set up before ADR-0016 still point into the checkout | Set them up once more after the first versioned install (O-12); from then on they start through the launcher. B-202 replaces them with `mctl hub hooks install`, which migrates and re-registers the hooks |
| Groundwork takes so long that nothing useful appears | Only a marked subset of Phase 0 blocks Phase 1; design starts in parallel; Phase 3 and 4 can swap |
| Windows-specific behaviour (toasts, autostart, kiosk window placement) | Spikes in Phase 1 and Phase 2 on the real machine; the Windows CI job |
