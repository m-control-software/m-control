---
name: change-contract
description: Change one of m-control's contracts — the tool manifest (ToolManifest, manifest.json fields), Tool Protocol v1 (ToolRequest, ToolEvent, exit codes), the config file (MControlConfig, ~/.m-control/config.json), discovery rules, or the mctl CLI surface (commands, flags, output). Use when a task adds, removes, renames or re-interprets a field, event, exit code, config key, command or flag in packages/core or apps/mctl (e.g. "add a `provides` field to the manifest", "let tools emit progress events", "add `mctl validate`", "support env vars in config"). Not for adding a tool that merely uses the contracts (use add-tool).
---

# Change a contract

A contract change touches several files that must agree, and every tool —
including tools in other roots this repo never sees — depends on it. The
rules are in `AGENTS.md` ("Contracts", "Decisions and docs") and
`docs/architecture/constraints.md` §2.

**Order of truth:** the spec in `openspec/specs/` says what the system does,
`packages/core/src/types.ts` holds the types, and the code follows both. So the
change starts as an OpenSpec change. Its steps are in
`.claude/skills/implement-item/SKILL.md` → "2. Specify it, when behaviour changes".
Code that differs from the spec is a bug, not a contract change: that section says
what such a fix needs.

## 1. Classify — then stop for approval

Answer these in the proposal, and present them to the user **before you edit
anything else**. What the prompt of a backlog item already decides is approved. A
breaking change always stops here.

- **What changes, exactly?** Field/event/key/command, old → new behaviour.
- **Additive or breaking?** Additive = an optional field, a new event type
  consumers may ignore, a new command. Breaking = anything an existing
  manifest, config, tool or script would now fail on or read differently.
  Breaking needs a new `manifestVersion` / `configVersion` **and** a migration
  path (what users run, what mctl does with the old version).
- **Who is affected?** Every tool in `tools/`, both templates, tools in
  other roots (ADR-0007: client repos in place), existing user configs.
- **Does it need an ADR?** Yes if it is hard to reverse, changes the protocol,
  or trades something off. Check first whether an ADR already covers it: a
  Proposed one in its Open Questions, or an Accepted one that rejected or
  deferred the same thing (0010 did, for `kind`, `visibility` and
  `requires`). Use the `write-adr` skill.
- **Tool-specific?** Core never gains a tool-specific type or key (open config
  schema). If only one tool needs it, it belongs in that tool.

## 2. Change, in this order

1. A failing test for each scenario of the delta spec, next to the change
   (`packages/core/test/`), including the error path.
2. `packages/core/src/types.ts`. Doc comments say what the field means and its
   default.
3. Validation — `validateManifest` in `packages/core/src/discovery.ts`, or
   `packages/core/src/config.ts`. Errors are `ManifestError` / `ConfigError`
   with the file path and the fix in the message.
4. Manifest changes: `packages/core/schemas/manifest.v1.schema.json` and the
   parity cases in `test/manifest-schema.test.ts` (add a valid and an invalid
   case for the new rule — the test fails if schema and core disagree).
5. Behaviour — runner, discovery, config merge, or `apps/mctl/src/commands/*`.
   Export anything new through `packages/core/src/index.ts`.
6. Templates (`templates/*`) and `test-support/` if tools must now do
   something differently; then every tool in `tools/`.
7. `mctl doctor`, if the change adds something a user can misconfigure.

## 3. Documentation — all of it, in the same change

- the spec: archiving the OpenSpec change updates it. Don't restate it elsewhere.
- `AGENTS.md` → "Contracts" if a rule there changes, and `tools/AGENTS.md` if tool
  authors are affected
- `docs/architecture/execution-model.md` if a reason, a diagram or an example there
  changes
- `docs/architecture/constraints.md` if a hard rule changes
- `CHANGELOG.md` `[Unreleased]`: under Added/Changed, and for a breaking
  change a **Migration** note saying exactly what users do
- `QUICKSTART.md` if first-run steps change

## 4. Verify and report

`pnpm verify`, and report its summary line. For a CLI change, also run the
changed command from the built bundle and show the output. State whether the
change was additive or breaking and, if breaking, the migration.
