# packages/contracts — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. What the shapes mean:
`openspec/specs/hub-api/spec.md`. A change of a shape is a change of
behaviour, so it starts as an OpenSpec change.

## Rules

- **The zod schemas are the only source.** The types come from `z.infer`, and
  `pnpm contracts` writes `packages/contracts/schemas/contracts.schema.json`, and from that
  `openapi.json` next to it. Never edit these files.
- **Everything that `src/index.ts` exports is in that file:** the schemas, and the tables
  (`ROUTES`, `TOPICS`, `ERROR_STATUS`, `SESSION_CONTENT`, `SETTING_DEFAULTS`, `CONVERSATION_LIMITS`). A table names a schema by its
  export, so export every schema that a route or a topic uses. A function cannot be
  exported.
- **After a change of any of it:** raise `CONTRACT_VERSION`, run `pnpm contracts`, and
  for a new shape or field add samples to `packages/contracts/test/samples.ts`.
- `pnpm contracts --same-version` keeps the number. Use it only when the version is not on
  `main` yet, for a corrected description, or when an update of zod changes the file.
- **Every field is always present.** `null` says that something is not known. No default:
  it would hide that nobody set the value. The one exception is a change that names only what it changes, such as
  `SettingsChange`: there a field is `optional()`, and one that is left out stays as it is. Never in what the hub sends.
- **What the hub sends is a `z.object`,** which drops a field that it does not know. **What
  it receives is strict** and refuses it: an action extends `Action`. Two bodies do not: the sign-in, because nobody is signed in yet whom a key could belong to, and
  `HookEvent`, because it is no action. That one has words with a shape and no text, and gets none.
- **A second kind of one message goes into `StreamMessage` in two steps,** first by `type` and then by `topic`, as
  `changed` and `gone` do. In one list, zod throws when it checks the first message; the compiler and the generator see nothing.
- **A `GET` can have a query: a strict object of texts, each with a shape.** It is a part of the address, so it has an id or a
  cursor, and never a text, a name or a path. What a request asks for goes there and not into the body of a `POST`
  when its answer is the text of a user: the answer of every action is kept for a day.
- **`conversation.ts` knows no agent.** No word of Claude Code gets in, and no field for what a tool was given or gave.
- Only what JSON Schema can say. How long a text is at most is not in it, so that is in a table. The generator refuses the rest, such as `refine` and
  `default`, and names the place. In `.meta()` only a description, a title and examples.
- It imports only zod, and no Node built-in: it also runs in the browser. It throws nothing
  of its own.
- **Every route has a scope, or the word `public`.** There are two public ones, and `packages/contracts/test/shapes.test.ts`
  names them. Another one is a decision of the owner.
- Add a shape when an item needs it, not before.

## What keeps Node out, and what does not

- The compiler refuses `process`, `Buffer`, `fetch`, timers and `node:fs`, because the
  package has no Node types. `pnpm boundaries` refuses an import of anything but zod.
- **Neither sees a cast:** `(globalThis as any).process`. ESLint warns about the `any`, and
  a warning fails nothing. Review has to catch it.

## Using it

- `import { AgentSession } from '@m-control/contracts'`: the schema and the type have the
  same name.
- zod takes time to load. In `mctl`, load this package only inside a command that needs it,
  with `await import()`.
- The hub compiles against its `dist/`. `pnpm build` builds it first.

## Checks

- `pnpm vitest run packages/contracts test/contracts`: the shapes, the generated file and
  the built package.
