# Design

## Context

[proposal.md](proposal.md) says why and what, and has the five questions for the owner. This file is for whoever writes
the code and knows only the repository. The owner answered 1 B, 2 B, 3 B, 4 A, 5 A;
[Other answers](#other-answers) says what was not chosen.

Decided before, and no choice here: the content policy, places after `#`, a script file for the theme, no service
worker ([design of B-105](../2026-12-30-b-105-page-from-the-hub/design.md), decisions 1, 4 and 5, and its
"Traps"); the look ([docs/design/README.md](../../../../docs/design/README.md), `mockup.html`: `.top`, `.lane`,
`.lanefoot`, `.none`, Settings → Appearance); that a screen keeps its brightness in its browser (README, "Where
settings are stored"); the rules of `apps/dashboard/AGENTS.md` and `packages/tokens/AGENTS.md`.

**A sentence marked "tried" was run** here: Linux, Chrome for Testing 159, Angular 22.3.4, the built page from a built
hub of a copy of this repository under `/tmp`. "Read" and "reasoning" are marked too. Nothing of it is on the branch.

## Goals / Non-Goals

**Goals:** the list "What a user notices" of the proposal, and "Done when" of the item.
**Non-Goals:** as "Not part of this change" there. Also no Playwright test runner (B-107) and no `pnpm look` on the
page (B-125): the check of this change is `scripts/smoke-page.mjs`.

## Decisions

### 1. Which layout

One function without a browser in it, `layoutFor(width, height, current?)`, with its numbers as data next to it, in
`packages/tokens/src/layout.ts`: the borders are sizes of the design, and `sizes.ts` has `UNIT` already. With `r` =
width / height in CSS px:

| | Layout |
|---|---|
| `r` ≥ 3 | strip |
| 2 ≤ `r` < 3, height < 480 px | strip. A header would take a sixth of such a window |
| 2 ≤ `r` < 3 | ultrawide |
| `r` < 2 | desktop. Below 1 it is stacked: decision 2 and question 5 |

- **A border holds for 5 %.** With a `current`, the layout changes only when `r` is beyond the border by 5 % of it
  (3 → 2.85 and 3.15; 2 → 1.9 and 2.1), and the height by 24 px (456 and 504). Without one, at the load, the plain
  table decides. So a window that rests inside of a band can show either layout, by where it came from. Reasoning; how
  it feels while dragging was not tried.
- **The smallest unit: 4 px,** in `UNIT` itself: `max(4px, 1cqh)`, `max(4px, calc(100cqw / 470))`,
  `max(4px, calc(100cqw / 780))`, the number as a constant in `sizes.ts`. The smallest text is 3.5 units, so 14 px.
  `:root { --u: … }` of `styles.css` goes, as the item says. `pnpm look` is not touched by it: its smallest unit is
  4.09 px.
- **So the layouts are not always as large as designed.** The strip is 100 units high only from 400 px on, and the
  desktop 470 wide only from 1880 px on. The shell has to hold in fewer units: see the last column. Tried as a static
  page with the real `tokens.css`, at the sizes in bold.

| Window | `r` | Layout | Unit | In units |
|---|---|---|---|---|
| **2560 × 720**, 2048 × 576, 1707 × 480 (the Xeneon) | 3.56 | strip | 7.2, 5.76, 4.8 px | 356 × 100 |
| **1920 × 1080** | 1.78 | desktop | 4.09 | 470 × 264 |
| **3440 × 1440** | 2.39 | ultrawide | 4.41 | 780 × 327 |
| **844 × 300** | 2.81 | strip, low | 4 | 211 × 75 |
| **960 × 1040**, half of a desktop | 0.92 | desktop | 4 | 240 × 260 |
| 1720 × 1400, half of an ultrawide | 1.23 | desktop | 4 | 430 × 350 |
| 1536 × 864, a laptop at 125 % | 1.78 | desktop | 4 (3.27 without the floor) | 384 × 216 |
| 2560 × 1080 | 2.37 | ultrawide | 4 (3.28) | 640 × 270 |
| 1000 × 450 | 2.22 | strip | 4.5 | 222 × 100 |
| 500 × 400, 390 × 844 | | desktop | 4 | below the smallest: scrolls |

- **The smallest shell is 160 × 60 units** (640 × 240 px at the floor). Below it the document scrolls; nothing is
  squeezed. That is the whole answer to "a very small window" and to a phone until Phase 7.
- **Who sets it.** `src/index.html` keeps `data-layout="desktop"`. The service `WindowLayout` of the shell sets the
  attribute with its first render, before anything is drawn, and again on `resize` with the current layout. It does so in
  an effect, so the attribute and the parts of the shell change in one frame: set in the listener itself, a picture showed
  the bar of the desktop with the sizes of the strip (tried). The tokens do the rest.
- The lane is `min(80 units, 40 %)` wide, so a narrow window keeps a board.

### 2. The shell

`src/shell/shell.ts`, the component `mc-shell`, with all styles in `src/shell/shell.css`, imported by `styles.css`.
The grid, in the words of the mockup (the classes there are the reference for sizes):

- **The lane is in every layout,** as in the mockup: 80 units wide, left of the main place.
- **desktop, ultrawide:** a bar of 13 units over both (`.top`): the full logo, the version, the row of tabs, then at the
  right end the Settings button and the clock. The lane has no foot there.
- **The row of tabs** (`.top .nav`, question 1) is a list with "Agents" alone, a link to the board. The next tab is one
  more line of that list and nothing else, and no tab exists for a place that does not. The settings lie over a place,
  so "Agents" stays marked while they are open; `aria-current="page"` is there only on the board itself. An address
  that names no place marks none.
- **strip:** no bar. The lane has the foot (`.lanefoot`): the symbol, the version, the clock, and Settings as a square
  button with the icon `settings` of the tokens. In the narrowest windows the foot has two lines: the clock with "PM" does
  not fit next to the version there. "PM" is small in both, so that 844 px still have one line.
- **A window that is higher than wide** (`r` < 1, with the 5 % of decision 1): the bar, then the lane over the whole
  width and as high as its content, then the main place. `layoutFor` says so with a second value, `stacked`.
- **Three named places** for whoever uses the shell, by content projection, each taking no room while it is empty:
  `lane-top`, the first thing in the lane; `lane-list`, below it; and `over-board`, a layer over the main place
  and over nothing else, so the lane stays readable under an opened view. An element there that is empty is not shown. The
  shell gives the places and no look. A fourth, `lane-calm`, is for what the lane says when there is nothing to list.
  See [decision 9](#9-the-seam-with-b-123).
- **Until B-209 the lane says "No agents" and one line** in `lane-calm` (question 3), as the mockup's lane without
  sources does. Only for a browser that is signed in: before that nobody knows what the hub has, and the page claims
  nothing. It is the component `mc-lane-no-agents`, and `app.ts` decides whether it is there.
- **What has no room scrolls in its own part,** the lane, the board or the settings, and never the page. That happens
  only close to the smallest size: `smoke-page` names the windows in which nothing scrolls.
- **The clock** shows hours and minutes in the form of the browser's language, from `Date.now()` at each tick, never
  by counting ticks (B-105, "A laptop that sleeps").
- **The arrow keys** move between the controls of the whole page (`src/shell/arrows.ts`, with the rule of the mockup), and
  leave a window alone that scrolls. Enter is the browser's own.
- Buttons are at least `--touch` high. Text of m-control is never cut: the version and the clock do not shrink.

### 3. Brightness

- **Kept as** one entry of `localStorage`, `m-control.appearance`, a JSON object: `{ "brightness": "dark" }`.
  `"system"` or nothing means the system. B-111 adds `theme`, `font` and `motion` to the same object.
- **Before the first paint:** `public/appearance.js`, plain JavaScript of about ten lines, named in the **head** by
  `<script src="appearance.js"></script>`, not `defer`. It reads the entry and sets `data-mode` on the root for `dark`
  and `light`, and nothing for anything else, also when the entry is no JSON or the storage throws (tried: all
  three; the page reports nothing under the policy).
- **Afterwards** a service of the shell (`src/shell/appearance.ts`) is the one that writes the entry and the
  attribute. It listens to `storage`, so another window of the browser follows (tried: the event arrives in a second
  tab of the page, and an installed app shares the storage of its browser).
- **Two writers of one rule.** The script cannot import TypeScript. A test runs the text of `public/appearance.js`
  against a made-up `document` and storage for each value, with the name of the entry taken from the service.
- **The colour of a window's bar:** `<meta name="theme-color">`, made by the service: `html` gets
  `background: var(--c-panel)` in `styles.css`, and the content is `getComputedStyle(document.documentElement)
  .backgroundColor`. A custom property is not resolved by `getComputedStyle`, a background is (tried). It is set again
  when the brightness changes and when the system changes (`matchMedia('(prefers-color-scheme: dark)')`). Tried in an
  installed app: its bar follows a changed tag at once. Tried in an installed app with the `rgb(…)` form too, which is
  what the browser gives.
- **Not in the head script:** Angular's build puts the style sheet at the end of the head, behind any script there, so
  that script cannot ask for a colour. Until the service runs, the bar has the colour of the manifest: question 4.

### 4. Places

`@angular/router` 22.3.4 with `withHashLocation()`. Routes: `''` the board; `settings` leads on to
`settings/appearance`; `**` a component that says that there is no such place and links to the board. Tried: a link,
back and forward, an unknown place, each without a report.

| | **Angular's router (chosen)** | A reader of `location.hash` of our own, about 40 lines |
|---|---|---|
| Size of the page | +111 kB (564 → 676 kB, tried) | 0 |
| B-111 (sections below `settings/`), B-125 (the kitchen sink, loaded when asked for) | There | To be built |
| ADR-0017's note of B-105 | Names it | |

- **The board decides what it shows:** not signed in → what `.door` says today (the words of `wordsFor`), in the main
  place; signed in → the statement of question 3, the component `mc-no-agents`, and below it "This browser is signed in
  since …". The settings need no hub.
- **Icons:** the tokens have them as text, and the page takes no text as HTML. `<svg mcIcon="settings">` makes their
  elements one by one; a test compares every one with its text.
- **Settings** (`src/shell/settings.ts`): the layout of the design, `.settings` with `.snav` (the one section
  Appearance, and Close, which leads to the board) and the page with the row Brightness: three `.pick`, the chosen one
  marked, "This screen only". Arrow keys and Enter work as in the design: an arrow moves, Enter chooses,
  Esc closes. Something that lies over the settings and takes Esc itself has to call `preventDefault`. On the strip the lane stays next to it.

### 5. A code that arrives in an open tab

`takeCode` of today runs once, at the load. For later ones `onLaterCode` in `src/hub/code.ts` registers a listener **for
`popstate`, before the application starts** and in the capture phase, so that it runs before the one of the router. When
the hash starts with `#code=`, it calls `history.replaceState` with the place where the page is, and hands the code on.

**The place comes from the router** (`router.url`), and from the address of the load until the router has started. The
listener cannot remember it by itself, as this design said at first: a tap on a link moves the page with `pushState`, and
that fires no `popstate`. The page would have gone back to the place of the load.

**One visit at a time.** `Visits` in `src/hub/visits.ts` runs the visit of the load and one for each later code, one after
the other. A code waits while a visit runs, and of two that wait the newer one counts. Two trades at once would leave the
hub with a device that nobody has. Tried with two codes in one tick and a third by a navigation: one device.

Tried, with a hash set by a script and with a navigation of the tab to `/#code=…`: the address shows the place as
before, the router does not move, back and forward never show the code, and one more entry of the same place is left
in the history. **A listener for `hashchange` is too late** (tried): the router has read the address by then, opens
"no such place" and writes the code back into the address, encoded.

### 6. The logo

`src/shell/logo.ts`, `mc-logo` with the input `kind`: `full` or `mark`. An `<svg>` in the template, as
`apps/dashboard/AGENTS.md` allows, with the paths of the kit and `fill: var(--c-brand-ink)` and
`var(--c-brand-spot)` from `shell.css`. `role="img"` and `aria-label="m-control"`.

- **Why not the files in an `<img>`,** as today: `<picture media="(prefers-color-scheme…)">` follows the system and
  not `data-mode`, so a chosen brightness would show the wrong one.
- **One colour comes by itself:** Signal sets `brand-spot` to `brand-ink`, and `[data-surface='need']` and `'fail'`
  set both (`packages/tokens/src/themes.ts`). Tried: the fills resolve to the colours of the kit in Panel.
- A CSS mask over the file was tried too, as B-105 asked: `mask: url('/brand/mark-on-dark.svg')` works under the
  policy. It is not needed. **Its trap is worth knowing:** a `url()` in CSS without a leading `/` is resolved by the
  build, which fails for a file of `public/`.
- `scripts/smoke-page.mjs` asks today for `document.images[0].naturalWidth`; that becomes "the logo has a size".

### 7. The files of the kit

The owner approved seven files for this part; the orchestrator has them. All go to `apps/dashboard/public/` under
their names of the kit.

| File | Goes to | Changed |
|---|---|---|
| `brand/mark-on-dark.svg`, `brand/mark-on-light.svg` | `public/brand/` | No. Not shown by the page: the reference for the test of decision 6, as `logo-on-*.svg` become |
| `icons/icon-192.png`, `icon-512.png`, `maskable-192.png`, `maskable-512.png` | `public/icons/` | No |
| `site.webmanifest` | `public/site.webmanifest` | No (question 4, A) |

- `public/brand/NOTICE.txt` names the new files too. `src/index.html` gets `<link rel="manifest"
  href="site.webmanifest" />`.
- A test compares each `d` of `logo.ts` with the files, and the manifest: its two colours, that every icon it names is
  in `public/`, `start_url` and `scope` `./`.

### 8. The app, and the hub

- **`apps/hub/src/adapters/page.ts`, `TYPES`:** `'.png': 'image/png'` and `'.webmanifest':
  'application/manifest+json'`. **Without them the build passes and the hub starts without a page** (tried: 503, and
  `page-not-read` with `PAGE_FILE` in its log). `smoke-page` fails then; add the types first.
- **Nothing else changes in the hub** (tried): Chrome asks for the manifest and for all four icons with
  `Sec-Fetch-Site: same-origin` and no `Origin`, so they pass the gate as any file; the policy has `manifest-src
  'self'`; both types are answered with the headers of every file, and asked again with `If-None-Match` on the second visit; a foreign `Origin`
  or `cross-site` gets 403. `--check` finds the manifest by its `href`. That it also finds the icons, which only the
  manifest names, belongs to B-127.
- **Installable without a service worker: tried.** `Page.getInstallabilityErrors` is empty for the page of the hub, in
  a Chrome without a window too; `Page.getAppManifest` reports no error; `PWA.install` installs it, without a
  window too; Chrome with a window shows its install button in the address bar. With a broken manifest the first one
  names the fault (tried: no manifest, no icon, an icon that is missing, `display: browser`).
- **In a context that is not kept,** as `smoke-page` uses, the list always has `in-incognito`. The check: no other
  entry.
- **The installed app** (tried with a window, under Xvfb): it opens `/` in a window without an address bar,
  `display-mode: standalone` matches, and the gate lets it in as a link (`Sec-Fetch-Site: none`). It is one app for
  each address with its port, so the installed hub and the one of a checkout are two apps with one name.
- **`mctl hub open` never reaches the app's window:** it opens the default browser. The app is signed in when that
  browser is, because they share a storage. Another browser is another device, as always.

### 9. The seam with B-123

B-123 owns `src/hub/`, this change `src/shell/`. **This change is merged first** (the orchestrator's advice to the
owner), and its proposal is pushed: its decisions 7 to 9 name what it expects here.

| File | This change | B-123, afterwards |
|---|---|---|
| `src/app.ts` | `mc-shell`, with `mc-lane-no-agents` in `lane-calm` and `<router-outlet />` | `<mc-hub-gone>` with `lane-top`; the row of `<mc-notices>` with `lane-list` and its opened view with `over-board`; the condition of `mc-lane-no-agents` |
| `src/shell/board.ts` | The words of the sign-in, or `<mc-no-agents />` | `<mc-board-says />` in the place of `<mc-no-agents />`, `Hub` in the place of `Visits`; `no-agents.ts` loses its first component |
| `src/hub/visits.ts` | New: the state of the sign-in, and one visit at a time | Goes, with `visit.ts` and `who-am-i.ts`: `Hub` has `state()` and `offerCode()` |
| `src/hub/words.ts` | New: `wordsFor`, moved from `app.ts` | Its own words |
| `src/main.ts` | The listener of decision 5, the router | `Hub` in the place of `Visits` |
| `src/styles.css` | Three `@import`s and `html` | One `@import` line |
| `scripts/smoke-page.mjs` | `expectPage` asks the shell; one line calls `smoke-page-shell.mjs` | One line that calls its own script |

- **How many sessions the hub has is not asked here.** The orchestrator's advice of 2026-12-30: `<mc-board-says>` knows it
  and takes the place of the statement, so an input that is always zero until then would only be taken out again. The
  statement is a component of its own for that reason. The spec says what has to be true.
- **"The hub does not answer" leaves the board** with B-123, whose `<mc-hub-gone>` says it in the lane.

## The check

`scripts/smoke-page-shell.mjs`, called by `smoke-page.mjs`, in the built page from the built hub. Each step fails on any
report of the browser:

1. Eleven windows, from 640 × 240 to 3440 × 1440, with the three places in each: the layout is the one of the table; the
   document does not scroll, and in ten of them no part of it either; no text is cut or covered
   (`scripts/look/measure.mjs`) or smaller than 14 px; no control is lower than `--touch`, covered or outside. Once
   dark with a mouse, signed in and with the longest words of somebody who is not, and once light with a touch screen. The
   clock says "12:48 PM", the longest it can. `--shots=<folder>` writes a picture of each for the verifier.
2. Brightness: Dark in a light system, chosen with the keyboard; the ground of every frame after a reload is dark; a second
   tab follows within a second; the logo and the colour for the bar follow.
3. Places: `#/settings`, back, an unknown place, and three codes in an open tab, which leave the address and the history
   and make one device.
4. The app: decision 8, and the content type of the manifest and of an icon.

Unit tests in `apps/dashboard/test/` and `packages/tokens/test/`: `layoutFor` over the whole table and both sides of
every band; the board and the lane in every state of the sign-in; the service of the brightness; the head script; the listener of decision 5; the logo and the manifest
against the files. By hand, one line for O-15: install the page from Chrome or Edge on Windows, look at the bar and
the icon in the taskbar, and start the app once while the hub is stopped.

## What was tried

| Tried | Result |
|---|---|
| The kit's files in the page, a hub of today | 503: the hub has no page. With the two types: all answered, with their type |
| What Chrome sends for the manifest and the icons | `same-origin`, no `Origin`; the second time with `If-None-Match` |
| `Page.getInstallabilityErrors`, `getAppManifest`, `PWA.install`, without a window | No error, installed. Four broken manifests are each named |
| The installed app with a window, light and dark | Opens; the bar has the colour of the tag, of the manifest without one, and follows a change at once |
| The same while the hub is stopped | The browser's "This site can't be reached", in a white frame |
| A script file in the head, with a good, a broken and a refused storage | `data-mode` before the application; no report |
| `storage` in a second tab | Arrives |
| The router after `#` under the policy, with the page of the hub | Works; +111 kB |
| A code after `#` in an open tab, taken out on `hashchange` | **Too late:** the router shows "no such place" and the code is back in the address |
| The same on `popstate`, registered first | The code is gone from the address and the history |
| The logo as `<svg>` with the colours of the tokens; a CSS mask over the file | Both work under the policy |
| `import { ICONS } from '@m-control/tokens'` in the page | Builds |
| The shell as a static page with `tokens.css` at five window sizes, dark and light, with the lane in each | The pictures of the proposal |

**Tried while it was built:** the installed app in a window, under Xvfb: the bar has the colour of the page in light and
follows a tap on Dark. Two places in 260 windows between 640 × 240 and 1540 × 1040 in American English, and in 65 of them
in Polish, Korean, Arabic and Bulgarian, for the form of the clock: nothing is cut or covered, and the page never scrolls.

**Only read or reasoning:** the bar of an installed app on Windows, and Edge; an install by a click; the feel of the
5 % while a hand drags.

## Other answers

- **1 A or C:** no `nav` in the bar, or three more tabs with a look for "not yet", which the tokens do not have.
- **2 A:** no `settings.ts` and no route for it; one button with the name of the current choice. The router then has
  one place and "no such place", and is still needed for decision 5 and B-125.
- **3 A or C:** other content of the board component only.
- **4 B:** `background_color` and `theme_color` of the manifest become `#1A2329`, and the test of decision 7 compares
  them with `THEMES.panel.dark.panel` instead of with the kit.
- **5 B:** below `r` = 1 the shell shows the sentence in place of the lane and the main place, under the bar.

## Traps

1. A hub that does not know a file type of the page starts without a page, and the build says nothing (decision 8).
2. `hashchange` is too late for the code; `popstate`, registered before `bootstrapApplication` (decision 5).
3. A script in the head runs before the style sheet is there (decision 3).
4. `getComputedStyle` gives a custom property as it was written, `light-dark(…)` included.
5. `url()` in CSS to a file of `public/` needs a leading `/` (decision 6).
6. `Page.getInstallabilityErrors` always has `in-incognito` in a context of `browser.newContext()`.
7. `PWA.launch` opens a tab unless `PWA.changeAppUserSettings` set `displayMode: 'standalone'` first. Only a check
   with a window would need it; `smoke-page` does not.
8. The traps of B-105 hold, above all: styles are files, `./no-eval` stays first, load the page from the hub.
9. `public/appearance.js` is outside of `src`: the `format` script of the app and its lint have to reach it.
   `test/format-script.int.test.ts` says what it expects.

## Risks / Trade-offs

- **The first day looks empty.** → It is: question 3. B-106 and B-125 fill it.
- **Two apps with one name** when both hubs are installed as apps. → A developer's problem only; the version in the
  shell tells them apart.
- **For a moment at the start the bar has the manifest's colour,** which is dark also in a light system. → Question 4.
  Two static tags with `media` would close it for the default theme and add raw colours to `index.html`; not done.
- **The page is a quarter larger:** 714 kB of script in place of 564, by the router, the shell and the tokens. → Read from memory on the same machine; Phase 7 decides on compression (B-105).
- **A third of the size is question 2.** → With A, this item is 2 sessions.

## Documents

No ADR. `docs/design/README.md` gets, under "Layout per screen", the table of decision 1 in short and the smallest
unit, and under "Logo and version" that the logo is drawn with the colours of the theme. `apps/dashboard/AGENTS.md`:
the head script and its test, the `popstate` rule, `url()` with `/`. `packages/tokens/AGENTS.md`: nothing.
`CHANGELOG.md`. `README.md`: one sentence on installing the page as an app.
