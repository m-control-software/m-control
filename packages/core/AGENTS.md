# packages/core — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. What each module does is
in `docs/architecture/OVERVIEW.md` → "Components".

## Rules

- This is a library: no `console.*`, no `process.exit`, no `process.argv`. It
  reports through return values and the classes in `packages/core/src/errors.ts`.
- It writes to the terminal in two places only: the `EventSink` implementations,
  and the runner, which passes on a tool's stderr and its own warnings
  (`docs/architecture/constraints.md` §1).
- It imports Node built-ins and nothing else. Of the product code, only
  `agents`, `mctl`, and the hub outside of its `domain` may import it
  (`docs/ROADMAP.md` §3, "Dependency rules").
- `packages/core/src/index.ts` is the public API, and a new export goes through it.
  Others import `@m-control/core`, never a path into this package.
- No type or key for a single tool. The `tools` section of the config is open.
- No agent either: what `agents` in the config means is in `packages/agents`, and `loadUserConfig()` hands it on as it is.
- There is one `ProcessRunner` for all runtimes. A runtime only changes the command
  that starts the tool (`resolveSpawnCommand`).

- `packages/core/src/installation.ts`, `packages/core/src/hub-place.ts` and
  `packages/core/src/hub-channel.ts` are here because `mctl` and the hub need the same rules and
  may not import each other. They load nothing but Node built-ins: `mctl` runs them often.
- **Whoever answers on the local channel is the hub only with the `proof` of its record** (B-118). `askHub()` and
  `askHubForSecret()` check it and take it out of what they give. Never print, log, send or return it, never compare
  two missing ones, and use nothing of a `foreign` outcome, no process id either.

## Changing a contract

Follow the `change-contract` skill. What the contracts say is in `openspec/specs/`.

- The types are in `packages/core/src/types.ts`, and `validateManifest` in
  `packages/core/src/discovery.ts` checks a manifest.
- `packages/core/schemas/manifest.v1.schema.json` has the same rules, for editors.
  Change both: `test/manifest-schema.test.ts` fails when they disagree.
- `packages/core/test/repo-manifests.test.ts` fails for any invalid manifest in
  `tools/` or `templates/`.

## Building and testing

- `mctl` compiles against `packages/core/dist`, so run `pnpm build` after a change
  before you try it there. Tests run on the sources and need no build.
- One file: `pnpm vitest run packages/core/test/config.test.ts`.
