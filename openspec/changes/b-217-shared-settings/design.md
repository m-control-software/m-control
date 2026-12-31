# Design

## The gist

- **Two settings that all screens share: the alert limit and the takeover limit.** In minutes, 10 and 30 at first, as
  the design has them.
- **They do something today.** Every tile of a waiting session has a wait bar. It is full at the takeover limit and has
  its mark at the alert limit. Both are fixed numbers of the tokens now, and follow the hub after this.
- **No alert comes before B-209.** So the section says what the limits do today, and one line says that no alert comes
  yet. That is question 1.
- **The hub keeps them in its store,** one row for each setting, added by a migration that only adds. A rollback keeps
  working, and going forward again finds the values.
- **Every screen gets them with its snapshot, and each change as one message** of a new topic `settings`.
- **One action changes them,** with the scope `admin`. Every browser has it; the command line has not, so it is the
  device that is refused.
- **The last change wins for each field.** The hub refuses a change that would put the alert limit at or over the
  takeover limit.
- **The audit says which settings were changed,** never to what.
- **The contract is version 8,** and only grows. An open page of version 7 loads itself again, as for every new version.
- **It is an M.** Three questions for the owner; the page is built with the advice.
- Nothing here was run. Every claim about the code of today names its file, and was read there.

Words: a **limit** is one of the two settings. The **section** is Settings → Alerts. A **stepper** is a minus, a value
and a plus.

## Questions for the owner

### 1. What does the section say before B-209 is merged?

Nothing raises an alert before B-209. B-111 turned down a section that "promises an alert that does not come".

| | What you see | What it leads to |
|---|---|---|
| **a** | The section Alerts, as the mockup lays it out. The rows say what is true today: "Mark on the wait bars at" and "Wait bars are full at". One line below: "No alert comes yet. Until then the limits move the wait bars." | B-209 changes two sentences to those of the mockup and takes the line out |
| **b** | The same, with the words of the mockup from the start: "Alert when a wait reaches" and "Take over the strip at", and the same line below | Nothing to change later. Until B-209 the rows name an alert that does not come, and only the line says so |
| **c** | No section until B-209. The hub, the contract and the bars are built; the limits can be changed by a request only | Nobody sees a shared setting, so "reaches the other screens at once" is proven by tests alone. B-209 grows by the section |

**Advice: a.** It is the rule of B-111, "a choice never claims more than is true". Another answer changes two
sentences (b), or takes one line out of the list of the sections (c).

### 2. Which values can be chosen?

| | Steps | Alert limit | Takeover limit |
|---|---|---|---|
| **a** | 5 minutes, as the mockup | 5 min up to 5 below the takeover limit | 5 above the alert limit up to 120 min |
| **b** | 1 minute up to 10, then 5 | 1 min up to the step below the takeover limit | up to 120 min |

**Advice: a,** until O-17 says what real work needs. The hub takes every whole minute from 1 to 1440, so another answer
changes one small table of the page and nothing else. At first they are 10 and 30, as approved with the design.

### 3. Does a demo hub keep a changed limit?

| | What happens | What it leads to |
|---|---|---|
| **a** | It keeps it in the store of its own folder, like its devices. The real hub never sees it | The demo is where you can try a limit. After that, the bars of a demo differ from the pictures until you set it back or delete the folder, which its mark says you can |
| **b** | Every start of a demo begins with 10 and 30. A change lasts until the demo stops | The demo always looks like the pictures. One more place where a demo differs from a real hub, and "survives a restart" cannot be tried there |

**Advice: a.** A demo and a real hub run the same code but for where sessions come from (B-106). `pnpm ui:shot` and
`pnpm e2e` start in an empty folder, so the pictures are the same either way. b is a store in memory for this one part.

## Decided without you

Each with what it costs to undo.

| What | How | Why | To undo |
|---|---|---|---|
| The names | `alertMin`, `takeoverMin` | Whole minutes, as the design counts | A new version of the contract and a migration: decide now |
| What the hub accepts | Whole minutes: 1 to 1439 for the alert limit, 2 to 1440 for the takeover limit, and alert below takeover | Wider than the page offers, so that question 2 and O-17 change no contract | Narrower later is a breaking change. Wider is not |
| Who may change | The scope `admin` | B-114, decision 10. A limit is the same kind of thing as who is signed in | One word in `ROUTES` |
| Who may read | The scope `status` | Whoever sees a wait bar needs its scale | One word in `TOPICS` |
| The alert limit must stay below the takeover limit | The hub refuses the change, with `INVALID_REQUEST`. It does not move the other limit | A screen never gets a value that nobody chose. The mockup does the same with a dimmed button | The check is one function |
| Two screens at once | Each request changes its field against the state of that moment. The later one wins, or is refused if it would cross the other limit | The item. No version number, no "somebody else changed it" dialog | - |
| The section is first in the list, and "Settings" opens it | As the mockup | The approved design | One line in `places.ts` and in `sections.ts` |
| A button at its end | Dimmed and without effect, and it keeps the focus | A control that is disabled loses the focus, and the arrows would start somewhere else | - |
| While it is being saved | The value is the one that was chosen, at once. Nothing else is shown | The hub answers in milliseconds. A word that flashes helps nobody | - |
| A change that got no answer | Is not sent again by itself. The row shows what the hub has when it is back | A limit that changes minutes later, by itself, is worse than one tap more | - |
| No route that reads | The stream has the settings | "Add a shape when an item needs it" | A row in `ROUTES` |
| No command in `mctl` | The command line has no `admin` | B-114: an agent with a shell must not move the limits of the alerts | - |
| The audit | The names of the changed settings, never a value | B-119, decision 7: "ids and values from closed lists" only. A name is from a closed list | The column stays; what is in it is one function |
| The language | English only | The page has no other text today (`lang="en"`, and every date and list is written as `en-GB`) | - |

## The contract

Version 8. `packages/contracts/src/settings.ts` is new.

```ts
/** What all screens share. One for each hub. */
SharedSettings = z.object({
  hubId: Id,
  alertMin: z.int().min(1).max(1439),      // a wait bar has its mark here; B-209: a wait this long is an alert
  takeoverMin: z.int().min(2).max(1440),   // a wait bar is full here; B-209: a wait this long takes over the strip
});
/** Names only what it changes. A field that is left out stays as it is. */
SettingsChange = Action.extend({
  alertMin: SharedSettings.shape.alertMin.optional(),
  takeoverMin: SharedSettings.shape.takeoverMin.optional(),
});
SETTING_DEFAULTS = { alertMin: 10, takeoverMin: 30 };   // a table, as ERROR_STATUS
```

| Where | What is added |
|---|---|
| `TOPICS` | `settings: { scope: 'status', entity: SharedSettings }` |
| `ROUTES` | `changeSettings`: `POST /api/settings`, scope `admin`, body `SettingsChange`, answers `SharedSettings` |
| `StreamSnapshot` | `settings: SharedSettings.nullable()`. `null`: this client may not read them |
| `StreamMessage` | `SettingsChanged`: `type: 'changed'`, `topic: 'settings'`, `cursor`, `entity`. In the list of `changed`, by `topic` |

- **The settings have a `hubId` and no `id`.** A hub has one of them. The requirement "an entity is named by its hub and
  its id" gets that sentence. With a second hub (later) a client has one for each.
- **There is no `gone` for `settings`:** they are never gone. The requirement that each topic has both says so now.
- **`optional()` in a body** is new in this contract, and the generator knows it (`scripts/contracts-schema.mjs`). What
  the hub sends keeps the rule "every field is always present". A later setting is one more optional field, so a client
  of today stays valid.
- **A body with no setting in it** is valid, changes nothing, and gets the state. The contract cannot say "at least
  one" without `refine`, which the generator refuses.
- **The answer** is the state after the change: ids and numbers, far below the 16 kB of an action.

**Two versions**

| Who meets whom | What happens |
|---|---|
| An open page of version 7, a hub of version 8 (after an update) | The page reads the number in the health or in `start` and loads itself again, once, as today. The hub serves its own page, so it gets version 8 |
| A page of version 8, a hub of version 7 (after a rollback) | The same the other way round: it loads the page of version 7, which has no section Alerts and bars at 10 and 30 |
| A client that is no page and knows version 7 | Gets a snapshot with a field that it does not know and may get a `changed` with a topic that it does not know. It ignores the field (B-113). **A client that parses strictly fails on the topic:** that is why the number rises |

## The store

One more migration, the third, with `onlyAdds: true`:

```sql
CREATE TABLE settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL,       -- JSON, so that a later setting can be a word
  changed_at TEXT NOT NULL
) STRICT;
ALTER TABLE audit ADD COLUMN subject TEXT;
```

One row for each setting that somebody changed. A setting without a row is its default: nothing is written at a start.
The table does not grow, so it needs no index beyond its key.

| The hub finds | It does |
|---|---|
| No row | Uses the default. Writes nothing |
| A row of a name that it does not know (a newer version was here) | Leaves it alone. Every statement names the rows that it reads and writes |
| A value that it cannot use: no JSON, no whole number, out of its range | Uses the default for that setting, writes nothing back, and one line in the log names the setting. The value of the newer version is there when that version comes back |
| Two values that are each good and cross (alert at or over takeover) | Uses both defaults, in the same way |
| A store that was damaged and replaced | The defaults. The notice `store-replaced` exists; its text on the page gets one sentence: the limits are 10 and 30 again |
| A newer store that it can use (after a rollback) | Goes on, as the rows above say. An older hub that does not know this table goes on too: the migration only adds |
| A newer store that it cannot use | Does not start, as today. Nothing of this item changes that |

**A change is one transaction:** every named setting or none. It is on the disk when the action answers
(`synchronous = FULL`), and the board is told only after that. So no screen ever shows a limit that a restart would
lose.

## The first real action

The order is the one of B-119, in `adapters/api.ts`: the gate, the body, the key, the action. The action is:

1. Put the change over the state of this moment, and check that the alert limit is below the takeover limit. If not:
   `Refused('INVALID_REQUEST', …)`. The message names no value.
2. Write the changed settings, in one transaction.
3. Put the new state on the board. The board tells every stream that may read it, before the request is answered.
4. Answer the new state.

Nothing in it waits, so "asks again who it is for" (`apps/hub/AGENTS.md`) does not apply yet.

| Case | What happens |
|---|---|
| **The same request again** (same key, same body) | The first answer, and nothing runs. This is B-119, now with a real route. Each tap on the page is a new intent and a new key |
| **The key with another body** | `IDEMPOTENCY_KEY_REUSED` |
| **A refusal because the limits would cross** | Is kept as the answer of that key, like every answer. Sent again later with the same key it is still refused, also when the other limit has moved meanwhile. That is what a key means; the page makes a new one |
| **A device without `admin`** (the command line) | 403 from the gate. No key is used, nothing is in the audit, nothing changes |
| **A device that was removed** | 401 from the gate, and its stream has ended with 4401. The page says that it is not signed in, as today |
| **A new device** | Gets the settings in its first snapshot. Nothing else is new for it |
| **The write fails** (the store is held for more than a second, the disk is full) | The fault goes to the log, the client gets `INTERNAL` with the words of today ("may have been done … the same request is safe"). The board is untouched, so no screen changes. In truth nothing was written |
| **The hub is killed between the write and the answer** | The limit is changed, and the same key gets `OUTCOME_UNKNOWN` after the restart. The page shows what the hub has, which is the truth |
| **Two requests at the same moment** | The store is synchronous and the action has no `await` in it, so one runs after the other |

**The audit gets a subject.** B-119 left it out until an action needs it (`apps/hub/AGENTS.md`: "The first real action
adds one, with a list of what may be in it").

- **What:** the names of the settings that the request names, in a fixed order, with a space between them:
  `alertMin takeoverMin`. Empty for a request that names none.
- **When:** in the same step as the key, before the action runs. So a record of an action that never finished still
  says what it was about.
- **How it stays safe:** an action has one function that gives its subject from the checked body, and every word of the
  result has to be in a closed list that stands next to it. A word that is not in the list is a fault before anything
  runs. A route that is an action and has no such function keeps the hub from starting, like one without a key.
- **Never:** a value, a body, a title. The record of a changed limit says who, when and which limit.

## The hub, part by part

| File | What changes |
|---|---|
| `adapters/store/migrations.ts` | The third entry, above |
| `adapters/store/settings.ts` (new) | Reads the rows of the names it is given, and writes some of them in one transaction. `partsOf()` and `Store` get `settings`; `tryStore()` writes one and reads it |
| `adapters/store/audit.ts`, `actions.ts` | `subject` in `insertRecord()` and in `begin()` |
| `app/settings.ts` (new) | The use case: the defaults, what is read at a start (the table above), `change()`. It gets the store part, the board and the `hubId` handed in, and throws `Refused` |
| `app/actions.ts` | `ActionRequest.subject`. `run()` gets it from its caller |
| `adapters/api.ts` | `createApi()` gets the subjects, one function for each action; `checkRoutes()` refuses an action without one |
| `domain/view.ts` | `Entities.settings`, and its amount: all of it, for a device with the scope |
| `app/board.ts` | `putSettings()`. The key of an entity without an `id` is its `hubId` |
| `app/stream.ts` | The snapshot gets `settings` through `viewOf()`: the one on the board, or `null` |
| `compose.ts`, `hub.ts`, `index.ts` | The settings are read after the store is open and put on the board before the server listens. `handlersOf` gets them too |
| `check.ts` | Below |

**On resume** (`apps/hub/AGENTS.md`: "a new topic needs an answer to that too"). A client that comes back with its
cursor gets the changes of the settings that it missed, in order, like those of a session. Nothing is ever pulled back:
who may read the settings does not depend on what they are. A change is one entry of the ring of 1000.

**The log** gets no value either: `settings-changed` with the device and the names, and `setting-not-used` with a name.

## The page

### What it shows

As [the mockup](../../../docs/design/images/strip-settings-alerts.png), left column only. The right column of the mockup
(what a failure does, sound, quiet hours) comes with B-209 and B-210.

```
Alerts                                                  All screens
[=======|                      ]      a wait of 8 minutes, as an example
0       Alert              Takeover
Mark on the wait bars at          [ − ]  10 min  [ + ]
Wait bars are full at             [ − ]  30 min  [ + ]
No alert comes yet. Until then the limits move the wait bars.
```

- **The frame is the one of B-111:** a component with the class `page` in the outlet of `Settings`, one line in
  `sections.ts`, one route, `#/settings/alerts`. It is what scrolls where there is no room.
- **The rows are as wide as one column of Appearance,** also on the strip and the ultrawide, where the page is wider.
- **A row wraps:** where the name and the stepper do not fit beside each other, the stepper goes below the name
  (640 × 240 at least; the built page shows where else). The same rule as the facts of About.
- **The stepper** is two `.btn` of the size for a finger and a value between them. The value has room for "120 min" in
  every font and has numbers of one width, so the buttons do not move when it changes. For a screen reader the two
  buttons are named "5 minutes less" and "5 minutes more", with the name of the row, and the value is announced when it
  changes.
- **The sample bar** uses the styles of the wait bar of a tile, with the length of a wait of 8 minutes. It follows the
  value that is shown in the rows, at once.
- **Colours, sizes and spaces** come from the tokens (`pnpm raw-values`). No new colour: the bar has its two, the
  buttons are `.btn`. A new size, if the stepper needs one, goes into `sizes.ts`.
- **Dark, light, every theme:** nothing here has a colour of its own, so the checks of B-111 for High contrast and
  Signal cover it when the section is in their list.

**In every window** that `smoke-page` knows (`WINDOWS` in `scripts/smoke-page-shell.mjs`: eleven, from 2560 × 720 down
to 640 × 240, with 844 × 300 and 640 × 480), by the rules of B-111: nothing cut, covered or too small, the page of the
section may scroll, and at 640 × 240 the list of the sections scrolls too. The section has two rows and one bar, so it
scrolls only in the lowest windows.

### By finger, mouse and keyboard

- A tap or a click on a button changes the value by one step. Holding it does not repeat.
- The arrows move the focus, as everywhere in the settings (B-111): left and right between the minus and the plus, up
  and down between the rows, left out to the list of the sections. Enter and Space press. No key of its own changes a
  value: the arrows have a meaning already.
- A button at its end has `aria-disabled`, looks dimmed, does nothing, and keeps the focus.

### What it says, state by state

Every sentence is in `src/hub/words.ts`.

| State | What the section shows |
|---|---|
| The hub has said the settings | The values, and both rows work |
| A change is on its way | The chosen value, at once. More taps go on from it. One request is on its way for each limit at most; the last wish is sent when it comes back |
| The hub said yes | The value of the hub, which is the chosen one unless another screen was later |
| **Another screen changes the same limit at that moment** | The later request wins in the hub. Both screens get both messages in the same order and end with the same value. The screen that was earlier sees its value change once more: no word, the value is the message |
| The hub refused because the limits would cross (the other one was moved elsewhere meanwhile) | The value of the hub, and under the row: "Not changed. The other limit was changed on another screen." |
| The hub says that this device may not (403) | The value of the hub, and: "This screen may not change settings." No browser is in that case today |
| The hub had a fault (`INTERNAL`, `OUTCOME_UNKNOWN`) | The value of the hub, and: "The hub could not save this. Its log says why." |
| No answer within two seconds | The value that the hub said last, and: "The hub did not answer. Look at the value when it is back." Nothing is sent again |
| **The hub does not answer** (`Hub.isOld()`) | Both rows are dimmed and do nothing, the values are the last ones known, and one line says: "The hub does not answer. The limits can be changed when it is back." The lane says since when, as on every place |
| Not signed in, or the page does not fit the hub | What the whole page says then, as today. The section has no values to show |

A line under a row goes with the next tap in that row, and when the section is left.

### The wait bars follow

- `tileSays()` in `src/tile/words.ts` gets the two limits with its `Moment`, and gives the part of the bar and the place
  of the mark. `Tile` sets the mark with a style binding on its bar, as `[style.width.%]` there and `[style.--high]` in
  the kitchen sink do. The content policy allows that.
- The limits are those of the hub: `Hub.settings()`. A change that is on its way moves the bar of the section, not the
  tiles.
- Where the page has no hub (the kitchen sink), and before the first snapshot, they are `WAIT_LIMITS` of the tokens.
  `--wait-mark-at` stays in the tokens for the specimen of `pnpm look`.
- A test holds `WAIT_LIMITS` equal to `SETTING_DEFAULTS`, so the design and the hub cannot drift apart.
- While the hub does not answer, the bars keep the last limits, like everything else that is old.

### Only `Hub` asks the hub

`Hub` gets `settings` (from the board, `null` before a snapshot) and `changeSettings(change)`, which gives one of
`ok`, `crossed`, `not-allowed`, `failed`, `no-answer`. The request itself is a file next to `sign-in.ts`: `POST`, JSON,
the credential in `Authorization`, a key from `crypto.randomUUID()` (the page is served from this machine, which a
browser counts as secure), and a limit of two seconds. Which request is on its way and what the user wished last is in
a small service of the section, not in `Hub`.

`test/fake-hub.ts` gets the route and the topic, and `hub-model.test.ts` a step "another screen changes a limit".

## The demo hub

It has a store of its own in its folder already (`hub.ts` opens one for every hub), so with question 3 a it needs no
code: a changed limit is kept there, and the real hub never opens that folder (`whyNotThisFolder()`). Its scenes have
waits from seconds to more than an hour (`app/demo-scenes.ts`), so both limits show on its board.

## The trial of a version, the tests and the checks

**`--check`** (`check.ts`), all in memory:

- `tryStore()` writes a setting and reads it.
- Three more lines in its table: a browser changes a limit and gets 200; the command line tries and gets 403; another
  browser that listens hears `changed`.

**Tests, written first**

| Where | What |
|---|---|
| `packages/contracts/test` | Samples of the three shapes; a body with an unknown field, with 0 and with 1441 is refused; `settings` is in both `changed` lists by `topic`; the two public routes are still the only ones |
| `apps/hub/test/store-migrations.test.ts`, `layouts.ts` | The third migration only adds; a store that a later version left: an unknown row, a value out of range, two values that cross |
| `apps/hub/test/settings.test.ts` (new) | The table of "The store" above, row by row; one field at a time, the last one wins; crossing is refused and writes nothing; a write that throws leaves the board as it was |
| `apps/hub/test/actions.test.ts`, `api.test.ts` | The subject is written with the key; a word outside of the list is a fault; an action without the function does not start; without `admin` nothing is in the store |
| `apps/hub/test/stream.test.ts`, `stream-model.test.ts` | The snapshot has the settings, `null` without `status`; a change reaches every stream once; a client that comes back gets what it missed. The model gets the step "change a limit" |
| `apps/hub/test/check.test.ts` | It passes; it fails for a hub whose route is missing |
| `test/hub-store.int.test.ts` (a real process) | A changed limit is there after a stop and a start, and after a kill |
| `apps/dashboard/test` | The words of every state above; the stepper at its ends; one request at a time for a limit; the bar of a tile with other limits; `hub.test.ts` and `hub-model.test.ts` with the topic |
| `apps/dashboard/e2e` | One journey: two browsers at a demo hub, a tap in one moves the bars in the other within a second |

**The checks of the built page**

- `scripts/smoke-page-settings.mjs`: `alerts` in its list of sections, so it is looked at in every window and font as
  the three of today. A limit changed by touch, by mouse and by the keyboard; a second browser follows; the hub is
  stopped and the rows are dimmed.
- **The kitchen sink:** a stage for the section in each state of the table above, with the longest values ("120 min")
  and a row that wraps. `pnpm look` checks it there in every font.
- Its cost in seconds goes into the commit message. An estimate: a third more looks at the sections, some 3 to 4 s on
  Ubuntu, more on `Windows, checks`, which is the longest job (B-134).

## Where it meets B-134 and B-109

Both are built now, on branches that are not merged. Whoever comes second merges `main` and repairs the seam.

| With | Where | What meets |
|---|---|---|
| **B-134** | `scripts/smoke-page-ring.mjs` (new there) | It looks at the ring of every control that can have the focus. The stepper's buttons are `.btn`, so they are found by themselves, and a ring that the page of the section cuts fails there. If B-134 is not merged when this is built, the section is checked by B-134 as soon as `alerts` is in the list of the sections |
| | `scripts/smoke-page-settings.mjs` | B-134 gives `look()` a fourth argument and adds steps to `checkKeys()`. This item adds a section to the list and steps of its own. Different lines, the same functions |
| | `apps/dashboard/src/kitchen-sink/` | B-134 adds the settings, the notices, the sign-in, the bar and the foot. This item adds the stage of Alerts. If B-134 is first, the stage goes next to the other sections; if this is first, B-134 finds one section more to add |
| | `apps/dashboard/src/shell/places.css`, `shell.ts`, `test/places.test.ts` | B-134 repairs the list of the sections and the arrows. This item adds rules for the stepper and a place. "Settings" opens Alerts after this, so a test of B-134 that expects Appearance there changes one word |
| **B-109** | `apps/hub/src/hub.ts` | Both add to a start, between the store and `compose()`: B-109 where sessions come from, this item the settings. Both change what `handlersOf` or `compose()` get |
| | `apps/hub/src/check.ts`, `test/check.test.ts` | Both add lines to the table of the trial |
| | `apps/hub/AGENTS.md` | Both add rules |
| | `apps/dashboard/src/hub/words.ts`, `src/kitchen-sink/`, `test/app.test.ts` | B-109 changes two texts of an empty board. This item adds sentences and a stage |
| | The board itself | With B-109 the bars of real sessions follow the limits too. Nothing to do: a tile does not know where its session comes from |

B-109 changes no contract and no store (its `tasks.md`), so the version 8 and the third migration are this item's alone.

**B-209, afterwards:** reads the two limits in the hub from the same use case, changes the two sentences of question 1,
and adds its settings as more optional fields and more rows. **O-17** comes before it and may change the steps and the
defaults: one table of the page, and one of the contract.

## The size

An S in the backlog. **It is an M:**

| Part | Why it counts |
|---|---|
| The contract | A new version, three shapes, a topic and a route |
| The store | A migration, and the rules for a store of another version |
| The first real action | The subject of the audit changes `api.ts` and `actions.ts`, which every later action passes |
| The page | The first control that asks the hub for something, with six states, in eleven windows and six fonts |

By the rules of the project that is a model for contracts and stored data, and a verifier of another one. What keeps it
from an L: no new package, no change of the installer or of `mctl`, and nothing that waits.

## What only Windows or a device can show

- The stepper under a finger on the Xeneon: the size of its buttons is the one of the tokens that O-6 has not tried.
- "System" as the font on Windows (Segoe UI): the width of "120 min" in the stepper.
- A screen reader on the stepper.

## Risks

- **The section says "Alerts" and no alert comes.** → Question 1, and the line under the rows.
- **Three branches change `hub.ts`, `check.ts` and the checks of the settings in one night.** → The table above. The
  seams are additions on different lines.
- **A page that shows its own wish before the hub's answer can show a value that never was.** → Only until the answer
  or two seconds, and only in the section. The tiles show the hub's.
- **`optional()` is new in a body of this contract.** → The first task is the shape and `pnpm contracts`. If the
  generator or `openapi.json` cannot say it, the fields become `nullable()` with `null` for "leave it": one line each.
- **`smoke-page` is close to the limit of its job on Windows.** → The cost is measured and written down; if it is more
  than 10 s there, the fonts of the section are checked in the three narrowest windows only.
