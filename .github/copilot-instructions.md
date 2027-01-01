# m-control — Copilot instructions

Read `AGENTS.md` at the repo root first. It is the canonical guide for every
AI agent: layout, commands, contracts (manifest, Tool Protocol v1, config),
skills, and code rules. This file is only a pointer. Change rules in
`AGENTS.md`, not here.

Some folders have an `AGENTS.md` of their own (`packages/core`,
`packages/contracts`, `packages/agents`, `packages/tokens`, `apps/hub`, `apps/mctl`, `tools`). Read it before you change anything there.

Multi-step procedures (add a tool, change a contract, write an ADR, cut a
release, author device profiles) are Agent Skills in `.claude/skills/`, which
this assistant loads by itself; `AGENTS.md` → "Procedures (skills)" lists
them. Run `pnpm verify` before calling work done — CI runs the same script.

The rules that are most often broken:

- Build and test from the repo root; `pnpm verify` runs everything CI does.
- Tool stdout is NDJSON `ToolEvent` lines only; tools read one JSON
  `ToolRequest` from stdin to EOF before doing anything.
- Throw the error hierarchy exported by `@m-control/core`, never a raw `Error`,
  in all code that may import `core`.
- Import core only as `@m-control/core`, never via internal paths.
- Never add tool-specific config types to core. Config is an open schema under `tools.*`.
- New tools come from `pnpm new:tool`, never a hand copy of a template.
