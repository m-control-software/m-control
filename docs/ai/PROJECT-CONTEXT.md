# m-control: Project Context

**Read `AGENTS.md` first**: layout, commands, contracts, procedures and code
rules live there and nowhere else. This file is the project-level picture a
new session needs on top of that. It deliberately does not repeat structure,
commands, rules or status, because those went stale every time they were copied
here.

## What it is

A personal control center for one developer's working day. It is a personal tool,
not a product. [VISION.md](../VISION.md) says why it exists and what it will never
be.

## Where it stands

- **What exists is the CLI and its tools.** `mctl` discovers and runs standalone
  tool processes over a small JSON/NDJSON protocol. The tools are listed in
  `AGENTS.md` → "Tools today".
- **They are in real use on a work machine**, device profiles and client packs
  included. New work must not break them ([ROADMAP §2](../ROADMAP.md#2-principles)).
- **The control center is being built next to them**: a resident hub, with a
  dashboard and the CLI as its clients. The layout table in
  [ROADMAP §3](../ROADMAP.md#3-target-architecture) says which parts exist already
  and which item brings each of the others.

## Where to look

| Question | Home |
|----------|------|
| What is being worked on, and what comes next | [BACKLOG.md](../../BACKLOG.md), the only place status is kept |
| Phases and target architecture | [ROADMAP.md](../ROADMAP.md) |
| How the code that exists is put together | [architecture/OVERVIEW.md](../architecture/OVERVIEW.md) |
| Why the control center is a hub with clients | [ADR-0015](../adr/0015-control-center-a-hub-with-clients-in-this-monorepo.md) |
| How an install is separate from the checkout | [ADR-0016](../adr/0016-versioned-install-separate-from-the-checkout.md) |
| What belongs in this repo, in the personal one, or with the client, and how secrets are handled | [ADR-0009](../adr/0009-repository-topology-and-personal-work-split.md) |
| How the dashboard should look and behave | [design/](../design/README.md) |

## Open decisions: read before structural work

[ROADMAP §5](../ROADMAP.md#5-decision-register) lists the open decisions and the
items they block. A decision becomes an ADR through the `write-adr` skill, and a
manifest change also goes through `change-contract`.
[ADR-0010](../adr/0010-tool-kinds-task-app-artifact.md) says which manifest fields
were already considered and rejected, or deferred.
