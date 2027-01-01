# Design

## Context

See [proposal.md](proposal.md) for the reason and `specs/hub-api/spec.md` for the requirements. The closest model is
`packages/tokens`: ESM, no Node types, a build that `pnpm build` does not run yet. `core` and `mctl` are CommonJS.

The owner's decisions of 2026-12-28 are in B-113 and are not repeated as choices here.

A rule for everything below: **what no item up to B-115, or B-109, needs is not here.** Adding a field later costs one
raised number and a page that loads itself again.

## Goals / Non-Goals

**Goals:** one source for types and JSON Schema; a shape that fails safe when somebody forgets a field; rules that
B-104, B-114 and B-115 can build on without asking again.

**Non-Goals:** support for older clients (Phase 7), several hubs in one dashboard (B-706), a public API for others.

## Decisions

### 1. The core of a session

Every field is always present. `null` means "not known", and in `title` and `branch` also "not shown to you". So a field that somebody forgot is an
error, and never looks like "nothing to say".

| Field | Values | What needs it |
|-------|--------|---------------|
| `hubId`, `id` | UUID | Naming it (decision 2) |
| `agent` | `claude`, `copilot`, `grok-build`, `codex` | First line of the tile: "Claude" |
| `surface` | `terminal`, `vscode`, `desktop`, or `null` | First line, the lane, and "Answer in the terminal". A wrong one sends the user to the wrong window, so it can be `null` |
| `project` | text or `null` | The name on the tile and in the lane. Tiles of one project sit together. It goes with the status |
| `title` | text or `null` | Second name. The lane adds it when a project has several sessions |
| `branch` | text or `null` | The line below |
| `status` | the ten of `packages/tokens` | Icon, words, colour, and the count in the lane |
| `statusSince` | time or `null` | The time on the tile, the wait bar, the order in the lane. With `stale`: since the last good reading |
| `statusSource` | `registry`, `hooks`, `log` | "Read from the registry". ROADMAP §2.3: every status records its source |
| `verified` | yes or no | "Probably working". With `stale` it is about `lastStatus`. `unknown` claims nothing, so it is never inferred |
| `readAt` | time | "read 2 s ago", and the age of "No reading" |
| `lastStatus` | seven statuses or `null` | "Last seen working". Read it only with `stale` |
| `sensitivity` | `local-only`, `status-only`, `full` | No screen. The hub needs it to decide who gets the session (B-115) |

Times are ISO 8601 in UTC, as in Tool Protocol v1.

**Sensitivity that is not known.** The shape has no default, so a session without one cannot be built or sent. The
hub sets `local-only` where no setting says anything else (rule 1 below). A default in the schema was rejected: it
would hide that nobody set it, and a client would see a value that the hub never chose.

**What `status-only` takes away** is one list in the package, `SESSION_CONTENT`: `title` and `branch`. These are the
"content" of the scope `content` too, so the word means one thing (rule 2). The name of a project is no secret, as the
owner decided on 2026-12-28: whoever may see the status of a session sees its `project` too. Sessions of a client are
protected by `local-only`, which keeps the whole session on the machine (ROADMAP §3, D-15). So `null` in `project`
means "not known" and never "hidden".

**`stale` next to `lastStatus`**, and not a flag "old" next to the last status. The flag would let a client show
"Working" and overlook that it is old. With `stale` as the status, a client that ignores the rest is still right. A
union that allows `lastStatus` only with `stale` was rejected: a simple list of fields is easier to use, and an extra
`lastStatus` does no harm.

**Left out of the sketch in ROADMAP §3**, and who brings it:

| Field | Item |
|-------|------|
| `control` | B-302, with the first managed session. Until then every session is observed |
| `pendingRequests[]` ("2 requests are open") | B-201 |
| `capabilities` | B-302, which has the flags that the UI reads |
| `profile` | B-203, one registry per profile. No tile shows it |
| `cwd`, `worktree`, `links[]` | B-211, the details of a session. A path is more than a tile needs |
| `surface: cloud` | B-207 |
| `repo` | Now `project`: a session can run outside of a repository |
| `observedAt` | Now `readAt`, the word of the design |

### 2. Ids

- **`hubId` is a random UUID that the hub makes once**, with its first store, and keeps in it. It is not the name of
  the machine: that is private, and it can change. An installed hub and a development hub have two.
- **An entity's `id` is made by the hub that sends it.** It stays the same as long as the hub shows the
  session, also when it has ended and after a restart of the hub, and is never given to another session. How the hub finds a session again is B-109 and B-201.
- **Across hubs, an entity is the pair `hubId` and `id`.** A copied store would give two hubs the same ids.
- **UUIDs, and not any text.** An agent's own session id would work today, but a path, a user name or a process id
  could then slip into an id, and ids go into logs and URLs. The cost: ids in the demo mode are not readable.

### 3. The event stream

After it connects, a client gets:

```
start     contractVersion, hubId, resumed
snapshot  cursor, sessions[]                      only when resumed is false
changed   topic, cursor, entity                   the whole new state
gone      topic, cursor, hubId, id                not shown any more, or not for you any more
```

**The end of a session is not `gone`.** `ended` is a status with a tile of its own, so the hub first sends `changed`
with the status `ended`. `gone` comes later, when the hub stops showing the session. A client that was away meanwhile
may see only the second, or a snapshot without the session. Two times are not decided here:

- **How long the hub keeps showing an ended session:** B-109, the first item in which sessions end. B-201 takes it
  over into the status machine.
- **How long its spot on the board then stays empty** (design README, "Layout per screen"): B-212. That is a matter of
  the dashboard, and starts with `gone`.

`start` is a message of its own because a client of another version has to read it, and nothing else.

**The cursor is a text that only the hub understands. It holds the sequence number; the message has no separate
one.** The item asks for "its sequence number and cursor", so the owner was asked, and agreed on 2026-12-28. The reasons:

- A client has no use for the number. Gaps are normal for it, because it does not get what it may not see. A number
  that is there invites a check for gaps, and that check would be wrong.
- A number alone is not safe. In a model of hub and client (3,000 random runs of 60 steps, with lost connections,
  restarts, replaced stores and restored backups) a bare number ended with a wrong board in 87 runs.
- The hub can change what is in it, for example to bind it to a device, without a new version of the contract.

**A new id for a new store is not enough.** In the same model, a cursor of store and number still went wrong in 69
runs. A restored backup keeps the id of the store and starts from an older number, so the numbers in between are used
twice. **So the cursor names the run of the hub, with a new random id at every start.** 0 of 3,000 runs were
then wrong. After a restart, every client gets a snapshot. With 20 sessions that is about 10 kB. The list of changes
can then stay in memory, and the store needs no table for it.

**A snapshot is always the safe answer.** Whenever the hub is not sure that it can go on, it sends one. The same model
went wrong in 375 runs when a session had become `local-only` while the client was away and the hub did not mind.

**One message for the snapshot, and not one per session with an end mark.** The client replaces everything in one
step, so there is no half-filled board and no question what a change in between means.

**A closed list of topics, today `sessions`.** `AttentionItem` becomes the second one (B-209), with a key of its own in the
snapshot.

### 4. Devices, scopes and public routes

```
Device   hubId, id, place: this-machine | elsewhere, scopes: Scope[]
Route    method, path, scope: Scope | 'public', response
Topic    scope: Scope, entity
```

- **No scope includes another one**, not even `admin`. A list says what it says, and a check is one line.
- **`place` has no default.** Without one the device is not valid.
- **`public` is a word that a route has to write, and no scope.** A device cannot hold it, and a topic cannot declare
  it. A missing scope and `scope: undefined` do not compile; both were tried. For what the compiler does not see, such
  as a cast, a test compares the full list of routes and topics with their scopes, so that a new or changed one is
  always a deliberate line in the diff. The check at the start of the hub is B-114.
- A device has no name and no expiry yet. B-114 adds what the credentials need, B-703 the rest.

**What the routes bring here:** the type `Route` and one route, health. `body` and `params` come with the first route
that has them. **B-104 brings** the adapter for Hono, the OpenAPI document and its check. The path of the stream and
how the cursor travels when a client connects are B-115: a browser cannot set a header on a WebSocket.

### 5. Actions

The base of every action is `{ idempotencyKey }`, and it is strict. An action adds its own fields next to it. No
action exists yet, so the package has only this base and a test that extends it.

| Case | Answer (rules for B-115) |
|------|--------------------------|
| Same device, same key, same action and body, finished | The same answer as the first time, also when that was an error. It does not run again |
| The first one is still running | The repeated one waits for it and gets the same answer |
| Same key, but another action or body | `IDEMPOTENCY_KEY_REUSED`, and nothing runs |
| The hub stopped in the middle | `OUTCOME_UNKNOWN`. It never runs a second time by itself: look at the state, then decide |
| Refused before it ran (invalid, no scope) | The key is not used up |

A key belongs to one device, so no device can ask for the result of another. The body is compared after it has been
read, so the order of its fields does not matter. The hub remembers a key for at least 24 hours.

An answer does not say that it is a repeated one: the client would do nothing with it.

### 6. Errors

`{ code, message }`, and the code decides the HTTP status through one table in the package. Codes are written as in the
tools (`UPPER_SNAKE_CASE`). A `details` field was rejected: it is where secrets end up, and no client needs it.

- `NOT_FOUND` is also the answer for something that the device may not see. `NOT_ALLOWED` would say that it exists.
- `NOT_ALLOWED` covers a missing scope and a foreign `Origin` or `Host`. The message says which.
- **The message names what was expected and never quotes what was sent.** zod already leaves out wrong values, but it
  quotes the names of unknown fields. This was tried. So the adapter of B-104 writes its own text.
- The package throws nothing of its own. It cannot import the error classes of `core`, and does not need them.

### 7. The version of the contract

`CONTRACT_VERSION` starts at 1. It is in the answer of health and in `start`.

**It is raised for every change of the generated file that reaches `main`,** also for an added field. The other choice,
only for breaking changes, needs a judgment each time, and a mistake shows as a dashboard that is silently wrong. A
raise costs one reload of a page.

**How a forgotten raise is noticed:** the file holds the version it was made for. After a change of a schema, the test
for the stale file fails. `pnpm contracts` then compares its result with the file. When the content differs and the
number does not, it stops and says to raise it. `--same-version` is the way past it, for a version that is not on
`main` yet and for a corrected text. It cannot see a changed meaning with the same shape, or somebody who uses the flag
wrongly. Both show in the diff, and `REVIEW.md` gets a line.

**Two branches that raise it to the same number** would merge without a word, and one version would mean two contracts.
So the line below the version has a digest of the content, and git reports a conflict there. After it is resolved,
`pnpm contracts` asks for the next number. This was tried with a real merge.

Rejected: a hash in place of a number (nobody could forget it, but the owner chose a number, and "newer" would be
lost), and a comparison with `main` through git (CI has only the last commit).

**Tolerance**

| Direction | Unknown field | Unknown value in a closed list |
|-----------|---------------|--------------------------------|
| Hub → client | Ignored | The message is not valid. The client treats it like another version: load again once, then say that it cannot tell (B-105) |
| Client → hub | Refused | Refused |

A misspelled field in an action must not be ignored. In the other direction, ignoring costs nothing. An unknown value
is not turned into `unknown`: that would hide the mistake.

### 8. The JSON Schema file

**One file, `packages/contracts/schemas/contracts.schema.json`,** with everything that the package exports under `$defs`,
and `$id: urn:m-control:contracts:<version>`. The routes, the topics, the HTTP statuses of the errors and the list of
content are no shapes, but an open client breaks with them as well. They are there as a `const`, with each schema by its
name, so every tool for JSON Schema can still read the file. One file per shape was rejected: references between files need a base
address, and nobody reads a single one today. B-402 can cut out what a provider needs.

**It says what is accepted.** zod's default describes what comes out of the parser, and then says that a session with an
extra field is invalid, although the parser takes it. The input side (`io: 'input'`) says the same as the parser: a
session may have extra fields, an action may not. This was tried with Ajv on 13 samples, with no difference.

**No default, transform, catch or refinement in a schema.** JSON Schema loses a refinement without a word, and types on
the two sides would differ. The generator knows what JSON Schema can say and refuses everything else, however deep it is
in a schema. So a kind that nobody thought of is refused too, such as a maximum length: zod counts it in UTF-16 units,
and JSON Schema in characters.

**The generator is `scripts/contracts-schema.mjs`,** and `scripts/contracts.mjs` is the command around it. It takes every schema that the package exports, under the name of
the export, so none can be forgotten. Run by `pnpm contracts`, it reads the build of the package, as `tokens-css.mjs`
does. The unit test imports its function, and there the alias leads to the sources. So the check needs no build, no
process and no new step.

### 9. The spec

**One capability, `hub-api`,** for the author of a client. `contracts` was rejected because it is the name of a folder,
and one capability per part (`hub-events`, `hub-access`) because each would be too thin today. The commands
`mctl hub …` belong to `cli`.

The spec has only what is true after this change: the form of what is sent, and what it means. **What a hub does is in
the list below** and becomes a requirement of `hub-api` with the item that builds it. `openspec/config.yaml` names who
can observe behaviour; the author of a client is added there.

## Rules for the next parts

| # | Rule | Item |
|---|------|------|
| 1 | A session whose sensitivity nobody set is `local-only`. | B-115 |
| 2 | `title` and `branch` go only to a device that has the scope `content`, and that is on this machine or the session is `full`. Any other device that may see the session gets `null` there. `project` goes to every device that may see the session. | B-115 |
| 3 | A device `elsewhere` gets no message about a `local-only` session. If it had the session, it gets `gone` or a new snapshot. | B-115 |
| 4 | What the hub sends has been through the schema, which drops every other field. So nothing from an agent's file gets out by accident. | B-104, B-115 |
| 5 | A snapshot is the complete state at its cursor. What follows is later than it, in order, and nothing in between is missing. The hub may skip a state that a newer one has replaced. | B-115 |
| 6 | Every start of the hub begins a new history. When the hub is not sure about a cursor, it sends a snapshot: another run, too old, damaged, or the device may now see other things. | B-115 |
| 7 | A client replaces everything with a snapshot, ignores `gone` for what it does not have, and keeps a cursor only after it has applied the message. | B-105 |
| 8 | `readAt` is never later than the real reading. **A new `readAt` alone need not be sent at once,** see the risk below. | B-109, B-115 |
| 9 | The topic `sessions` needs the scope `status`. | B-115 |
| 10 | The five cases of decision 5. | B-115 |
| 11 | A session that ends is sent as `changed` with `ended`, and as `gone` only when the hub stops showing it. | B-109, B-115 |

## The package

- `"type": "module"`, one export with types, `types: []` as in `packages/tokens`. With that, `process`, `Buffer`,
  `fetch`, `URL` and timers do not compile. This was tried.
- `require()` works too: Node 24 loads ESM that has no top-level `await`. Loading zod took 56 to 74 ms here, so `mctl`
  should import the package only inside a command that needs it. `await import()` does that.
- All of it is 94 kB minified and 25 kB compressed in a browser bundle. It ran in a context without any Node or
  browser object and with `eval` forbidden. zod tries `new Function` once and goes on without it. A strict content
  policy may log that; `z.config({ jitless: true })` in the dashboard stops it (B-105).
- `zod` is declared in the package and in the root, because the generator needs it.
- **The test of the built package builds it itself,** with `tsc` into a temporary folder that has the `package.json`
  and a link to zod. **The link is a junction on Windows** (`symlinkSync(target, path, 'junction')`, as in
  `test/boundaries.int.test.ts`): a symbolic link to a folder needs a right there that an ordinary user does not have,
  and CI would not show it, because its user is an administrator. The test then starts Node with `import` and with `require`. So it tests what `exports` says, needs no
  step before it, and never sees a stale `dist/`. The build took 1.3 s here. It is an integration test.
- **Mutation tests: not yet.** The package is data, without a decision in it. ROADMAP §7.2 keeps "later".

## `pnpm boundaries`

Both options were tried with dependency-cruiser 18.9.1, in a small repository with 18 cases. This repository
passes with both on, in about a second as before.

| Form | Before | Now |
|------|--------|-----|
| `import`, `export … from`, `import x = require()` in `declare module`, `declare namespace` and `.d.ts` | unseen | reported |
| `process.getBuiltinModule('fs')`, also `globalThis.process.…`, with `?.` and in JavaScript | unseen | reported |
| `import('…')` as a type inside `declare` | reported | reported |
| `process['getBuiltinModule']('fs')`, `const { getBuiltinModule } = process`, `(process as any).…`, a name in a variable | unseen | **still unseen** |

In `packages/contracts` and `packages/tokens` the last row does not compile, because `process` does not exist there. One
form gets past both checks: `(globalThis as any).process`. ESLint warns about the `any`, and a warning fails nothing. So
that form, and the last row everywhere else, stay a matter of review, and the header of `boundaries.mjs` and the constraints say so.

## Risks / Trade-offs

- **The age of the reading can flood the stream.** The registry is read every 2 s, and each reading gives every session
  a new `readAt`. Sent as it is, 20 sessions are 10 full messages a second, all day. → Rule 8 lets the hub hold it
  back; "read 10 s ago" is then a little too old, but never too fresh. B-109 decides how long. The better answer may be
  one time per source, when B-203 brings sources as something to show.
- **Rules without a hub can turn out wrong.** → They are in this document and not in the spec. B-115 may change one and
  says why.
- **The generated text depends on zod.** An update can change the file without a change of the contract. → The test then
  fails on the update, and `--same-version` is right there.
- **A wrong shape is cheap now and expensive in Phase 7,** when other devices have old clients. → B-702 looks at the
  contract again before the first one is paired.
