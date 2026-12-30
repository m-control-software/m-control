# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task, and its traps.
The seven files of the kit come from the orchestrator; nothing else of the kit is committed.

## 1. The layout, in the tokens

- [x] 1.1 `packages/tokens/src/layout.ts`: the borders as data and `layoutFor(width, height, current?)`. Tests: every
  row of the table of decision 1, both sides of each band with and without a current layout, and `stacked`
- [x] 1.2 The smallest unit in `sizes.ts` and in `UNIT`; the test of the CSS; `pnpm look` still passes

## 2. The hub

- [x] 2.1 `page.ts`: `.png` and `.webmanifest`, with a test for each type and one over `api.fetch` for the manifest

## 3. The files of the kit

- [x] 3.1 The seven files into `apps/dashboard/public/`, unchanged; `NOTICE.txt`; the link of the manifest in
  `index.html`. A test for the manifest against its files and its two colours

## 4. The shell

- [x] 4.1 `mc-logo` from the paths of the kit, with a test against the four files of `public/brand/`
- [x] 4.2 `mc-shell` with `shell.css`: the lane in every layout, the bar with its row of tabs or the foot, stacked in a
  high window, the three places, the clock. `styles.css` loses `.door` and `:root`
- [x] 4.3 The service that sets the layout with the first render and follows `resize`
- [x] 4.4 The board and the lane: the words of the sign-in when not signed in; the statement of question 3 with no
  session; nothing about agents before the sign-in

## 5. Brightness

- [x] 5.1 `public/appearance.js` in the head, and its test with a good, a broken and a refused storage
- [x] 5.2 The service: the entry, `data-mode`, `storage`, the tag for the bar's colour, the system that changes
- [x] 5.3 The settings with Appearance and Brightness, by touch, mouse and keyboard

## 6. Places

- [x] 6.1 `@angular/router` in `package.json`; the routes; "no such place". `pnpm audit` for the handoff
- [x] 6.2 The listener for `popstate` before the start, with a test; one visit at a time

## 7. The check, and the documents

- [x] 7.1 `scripts/smoke-page-shell.mjs`: the four steps of "The check", `--shots`, and what `expectPage` asks. Its seconds
  go into the commit message
- [x] 7.2 `docs/design/README.md`, `apps/dashboard/AGENTS.md`, `README.md`, `CHANGELOG.md`, the purpose of the
  `dashboard` spec
- [x] 7.3 `pnpm verify`; the pictures of `--shots` looked at, at every size, dark and light
