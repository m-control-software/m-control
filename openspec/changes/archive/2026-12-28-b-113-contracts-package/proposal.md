# Proposal

## Why

The hub (B-104, B-114, B-115), the dashboard (B-105) and the CLI have to agree on what a session, an event, an
action and an error look like. Without one definition, each part would write its own, and they would drift apart.
Identity, scopes and sensitivity are expensive to add later, so their shapes have to be there before the first route.

## What Changes

- A new package, `packages/contracts`: zod schemas, and the TypeScript types and one JSON Schema file made from them.
  It runs in the browser, in the hub and in the CLI.
- **The core of a session:** 14 fields. Each is on a tile, names the session or decides who may see it.
- **The messages of the event stream:** a start, a snapshot, "this is its new state" and "this is gone", with a
  cursor to resume from.
- **Who asks and what they may do:** a device with its place and its scopes. A route or a topic without a declared
  scope does not compile, and "public" has to be written out.
- **The envelope of an action** with its idempotency key, **the form of an error** and its codes, and **one version
  number** for all of it.
- `pnpm contracts` writes the JSON Schema file. It refuses to change it while the version number stays the same.
  A unit test fails when the file is stale, so `pnpm verify` gets no new step.
- `pnpm boundaries` also sees imports inside `declare module` and calls of `process.getBuiltinModule()`.
- The rows of the ROADMAP that say B-104 name the right part of the hub.

Nothing uses the package yet, and nothing changes for a user of `mctl` or for a tool.

**Not part of this change:** a hub, a route other than the shape of its health, OpenAPI (B-104), credentials
(B-114), a store, and how the hub resumes a stream (B-115). [design.md](design.md) has the rules that those items
get from here. They become requirements when a hub keeps them, because a spec says what the system does today.

## Capabilities

### New Capabilities

- `hub-api`: what the author of a client of the hub can rely on. This change brings the form of what is sent: the
  session, the stream messages, the device, the action, the error and the version. B-104 adds the health route,
  B-114 who gets in, and B-115 the behaviour of the stream and of a repeated action.

### Modified Capabilities

None. The contracts of `core` (`tool-manifest`, `tool-protocol`, `config`) do not change.

## Impact

- **New:** `packages/contracts` with its own guide, `scripts/contracts-schema.mjs` and the command `pnpm contracts`.
- **New dependency:** `zod` 4.6.7, public since 2026-10-12. It is in the lockfile already, through OpenSpec, so no
  new code is downloaded. It has no dependencies and no install script.
- **Changed checks:** `scripts/boundaries.mjs`. The repo as it is today passes with both options on.
- **Later parts of the hub** import the types from here. `packages/tokens` may not, so a test compares the statuses.
- **`openspec/config.yaml`** also counts the author of a client of the hub as someone who can observe behaviour.
- An installed version does not get larger: `mctl` does not import the package yet.
