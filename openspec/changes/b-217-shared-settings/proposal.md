# Proposal

## Why

Every screen has its own look since B-111. Nothing is shared yet: the design says that the alert limit and the takeover
limit are settings of all screens, and today they are two numbers in the tokens (10 and 30 minutes) that nobody can
change. B-209 needs them from a setting, and it is an M without them.

The hub also has no real action yet. B-119 built the keys and the audit and proved them with routes of the tests. The
first real one "has to show the mechanism again" (`BACKLOG.md`, B-119), and it adds the one thing the audit lacks: what
an action was about.

**What the two limits do today, checked in the code:** every tile of a session that waits has a wait bar
(`apps/dashboard/src/tile/tile.ts`). The bar is full at the takeover limit (`waitedPart()` in `tile/words.ts`) and has
its mark at the alert limit (`--wait-mark-at` of the tokens). So both limits move something that a person sees, on every
tile that waits. The lane has no bar yet, and nothing raises an alert or takes over before B-209.

So "they do something today" means this and no more: they set the scale of the bars of the sessions that wait. In a demo
hub those are the sessions of its scene. In a real hub there are none until B-109 is merged, which puts the real
sessions on the board, and from then on they are the real ones.

## What Changes

- **The hub keeps two settings for all screens:** the alert limit and the takeover limit, in minutes, 10 and 30 until
  somebody changes them. They are in the store, so they survive a restart.
- **Every screen has them at once.** They come with the snapshot of the stream, and a new topic `settings` sends the
  whole state after each change.
- **One route changes them,** `POST /api/settings`, with the scope `admin`: the first real action. It names only the
  fields that it changes, and the last change wins for each field. The alert limit stays below the takeover limit. The hub
  writes both limits with every change, so what a screen shows is what a restart finds.
- **The audit says which settings an action changed,** and never their values.
- **The settings get the section Alerts,** with the two limits and a wait bar that moves with them. Its words say what
  the limits do today ([the question](design.md#the-question-for-the-owner)).
- **The wait bars of the tiles follow the limits** of the hub, on every screen, without a reload.
- **The contract gets version 8.** Everything is added: no field, route or message of today changes.

**Not part of this change**

| What | Where it goes |
|---|---|
| An alert, a takeover, "Remind me", what a failure does | B-209, which reads the two limits from the hub |
| Sound and quiet hours | B-210 |
| A wait bar in the lane | B-209, with the list of the waits |
| A command of `mctl` that reads or changes a setting | Nobody asked. The command line has no `admin`, on purpose (B-114) |
| A route that reads the settings | The stream has them. A route comes with the first client that has no stream |
| Reading the audit | As B-119 left it |

## What a user notices

The owner's yes to this proposal, with the pictures of the built page, is also the go for the merge when the result is
this list:

1. Settings has a fourth section, Alerts, first in the list, marked "All screens". It has a wait bar and two rows, each
   with a minus, a value and a plus.
2. A tap on a plus changes the value, the mark or the length of the bar in the section, and every wait bar on the
   board of this screen and of every other screen, within a second and without a reload.
3. After `mctl hub stop` and `mctl hub start` the values are as they were left, in a demo hub too.
4. The alert limit cannot reach the takeover limit: the button that would do it is dimmed and does nothing.
5. While the hub does not answer, the two rows are dimmed and say so. They work again when it is back.
6. In the built page nothing of the section is cut in any font, in the windows that `smoke-page` checks.

## The question for the owner

One, in [design.md](design.md#the-question-for-the-owner): what the section says before B-209. It has the advice and what
another answer costs. The page is built with the advice, so that the pictures show it.

## The size

**It is an M, not the S of the backlog.** It changes the contract, adds a table to the store, is the first real action,
and brings the first control of the page that asks the hub for something. Each part is small; together they touch four
packages. [The design](design.md#the-size) has the count.

## Capabilities

### Modified Capabilities

- `hub-api`: the shape of the shared settings, the topic `settings`, the snapshot, and the route that changes them.
- `hub`: where the settings are kept, what a start reads from a store of another version, the audit of an action, the
  trial of a version, and the demo.
- `dashboard`: the section Alerts, what it says while the hub is asked, and wait bars that follow the limits.

## Impact

- `packages/contracts`: `settings.ts` (new), `stream.ts`, `routes.ts`, `version.ts`, the generated files, the samples.
- `apps/hub`: `adapters/store/` (a migration, `settings.ts`), `app/settings.ts` (new), `app/actions.ts`, `app/board.ts`,
  `app/stream.ts`, `domain/view.ts`, `adapters/api.ts`, `compose.ts`, `hub.ts`, `check.ts`, `index.ts`, their tests.
- `apps/dashboard`: `src/hub/` (the board, `hub.ts`, the request, the words), `src/shell/settings/` (the section and
  its stepper), `src/board/` and `src/tile/` (the bars), `src/kitchen-sink/`, the styles, their tests.
- `scripts/smoke-page-settings.mjs`, `scripts/look/`, `test/` (the hub with a real process).
- `docs/design/README.md`, `CHANGELOG.md`, `apps/hub/AGENTS.md`, `packages/contracts/AGENTS.md`,
  `apps/dashboard/AGENTS.md`.
- No new package. `packages/tokens` keeps `WAIT_LIMITS` as the values of the design, and a test holds them equal to the
  defaults of the hub.
