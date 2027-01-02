# apps/dashboard — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. The page of m-control, in Angular
(ADR-0017). The hub serves it (`openspec/specs/hub-api/spec.md`). How it looks:
`docs/design/README.md`.

## Rules

- **Only the built page from the hub is the page.** The hub sends a content policy with it that
  allows nothing inline, and `ng serve` sends none. So what breaks a rule below works on the dev
  server and is missing, without a word, in the page of the hub. `node scripts/smoke-page.mjs` opens the real one and fails
  on anything that the browser reports.
  - Styles are files, reached from `src/styles.css`. Never `styles` or `styleUrl` of a component, and no
    `<style>`: Angular puts all of these into the page. A binding such as `[style.width.%]` is fine.
  - No inline script and no `data:` address. An icon is a file, or an `<svg>` in a template.
  - Text from outside is shown with `{{ }}`. No `[innerHTML]` and no `bypassSecurityTrust…`.
- **`import './no-eval'` stays the first import of `src/main.ts`, and of `src/hub/hub.ts`.** It has to run before anything
  that makes a schema. A place that is loaded only when it is opened puts what it shares with the rest into a file of its own,
  which runs before `main.ts`.
- **One copy of zod.** Its range in `package.json` is the one of the contracts. With two, the
  page is twice as large and `no-eval.ts` reaches only one of them.
- No path alias: relative imports. It may import `contracts`, `tokens` and its npm packages.
- The page sends every request to the address that it came from. No port and no host in the code.
- Sizes of the tokens exist only inside of an element with `data-layout`.
- The places are after `#` (`withHashLocation`), in `src/shell/routes.ts`: the hub answers `/` and
  the files of the page, and no other path. A tab in the bar is one line in `src/shell/shell.ts`.
- **A one-time code can arrive after `#` at any time.** `onLaterCode` is registered in `main.ts`
  before the application starts, and for `popstate`. Later, or for `hashchange`, the router has read
  the code and writes it back into the address.
- What fills the lane or lies over the board goes into a place of `mc-shell`, by its attribute:
  `lane-top`, `lane-list`, `lane-calm`, `over-board`. What takes Esc or an arrow key itself calls
  `preventDefault`.
- `public/appearance.js` sets the look of the screen before the first frame, and `src/shell/appearance.ts`
  does it afterwards. Change the two together; `apps/dashboard/test/appearance.test.ts` runs both, and compares the ids of
  the themes and fonts in the first one with the tokens.
- **Nothing shows a font before `Fonts` (`src/shell/fonts.ts`) has all of it**, or its texts are gone for three seconds while the
  hub hangs. Never `document.fonts.load()`: a file that failed once is never asked for again.
- A section of the settings is one line in `src/shell/settings/sections.ts` and its route, and not before it works. A key gets its line in
  `keys.ts` with the item that makes it work. A page of a section has the class `page`: it is what scrolls, and where up and down stay.
- In CSS, `url()` to a file of `public/` starts with `/`. Without it the build looks for the file and fails.
- **Only `Hub` (`src/hub/hub.ts`) touches the stream, the health, and what the browser keeps of the sign-in and of closed notices.** Everything else reads its signals.
  Never show what `sessions()` or `devices()` have as current while `isOld()`.
- **What the page changes in the hub it asks for with a method of `Hub`,** such as `changeSettings()`, which gives one word for what came
  of it. The answer puts no value on the page: what all screens share comes on the stream, in the same order for all of them. The page
  shows what was chosen at once, sends one request at a time for everything that the hub judges together, and sends nothing again by
  itself (`LimitsChanges`).
- **A control that does nothing now has `aria-disabled`,** never `disabled`: it would lose the focus, and the next arrow key would begin
  at the top of the page.
- Every sentence about the hub is in `src/hub/words.ts`, of a tile in `src/tile/words.ts`, of the lane in `src/lane/words.ts`, and of an
  open session in `src/session/words.ts`.
- **A text on a tile goes through `[mcFit]`** (`src/tile/fit.ts`), which measures it: a name of the user loses its middle, and a
  text of the page is a list of forms, of which the last one fits the smallest tile in every font. The element is as wide as its
  room, not as its text, and nothing else writes into it. A name has `data-user`; what the page says in the place of one has not.
- **Everything that a tile or the lane can say is on a stage of `#/kitchen-sink`** (`src/kitchen-sink/`), next to the longest text
  that can stand beside it. `pnpm look` checks it there, and nowhere else in every font. No link leads there.
- **Every component is there too,** or `pnpm look` fails: what is no tile and not of the lane is on a whole page, a line in `pages.ts`.
- **The ring of the focus is whole.** A new control in a part that scrolls or at an edge has room for it, or has it inside as `.tile`.
  `scripts/smoke-page-ring.mjs` looks at every one, in every place that `checkWindow()` sees.
- **The text of a conversation is hostile, and is somebody's.** `session/message.ts` shows it, and nothing else does: no
  `[innerHTML]`, no link, no picture. `session/markdown.ts` gives it its forms, without a pattern that can go back and with at most 2,000
  elements, or a text could hold up the page while somebody waits. Only `Conversation` (`hub/conversation.ts`) has the text, only while the
  session is open. Never put it into a storage, an address, a title or the console.
- An open session says more than its tile, and never more than is known: what waits is lit by the status alone, never by the log.
- **Of the two buttons of an open session, only the outcome `shown` says that something is in front** (`actedWords()` in `src/session/words.ts`). Every
  word of the contract has its sentence there, and a page of the kitchen sink.
- What covers the lane (`OpenSession.isWhole`) shows `mc-wait-line`: a wait that begins has to be seen at once.
- **What follows the size of the window does it in the event `resize`,** and by a `ResizeObserver` only for the rest: Chrome can
  tell that one a frame or two later, and draws the old sizes until then. The event too can come a frame after the size, so a check
  that resizes the window uses `resizeWindow()` of `scripts/smoke-page-shell.mjs`, and never waits for a frame or `innerWidth`.
- **Every time on the page reads the one clock, `src/now.ts`.** Two clocks say two numbers for the same moment.
- **A time on the page is the clock minus a time,** never a sum of ticks: the machine sleeps, and Chrome slows the timers of a
  hidden tab to one a minute.
- A time of day is written with `timeOfDay()` of `src/time.ts`, never in the way of the browser's language.
- **The page of a demo hub says so all the time** (`Hub.isDemo`): the label `DEMO` and the frame are in `mc-shell`, in every
  layout. Whatever is new on the page covers neither, and shows no session before the first message of the stream. A command
  is shown with `<mc-todo>` and in no other way: it adds `--demo`. A number of sessions there is one of "made-up sessions".
  The hub writes the title of its tab into the page, so no route has a `title` and nothing here sets one.
- A view over the board sets `inert` on what is below it (`src/app.ts`).
- No service worker: it would show the page of an older hub.

## Building and testing

- `pnpm build` at the root builds the tokens, then this page, then the hub, which takes a copy of
  `apps/dashboard/dist/browser/`. To see a change in the hub, build both and start the hub again.
- The dev server: `pnpm --filter @m-control/dashboard start`, and in another terminal `mctl hub open --at=http://127.0.0.1:4200`,
  with the `mctl` of this checkout. It asks the hub of the checkout on its usual port. For its demo hub, add `--configuration=demo`
  to the first and `--demo` to the second.
- A change in `hub.ts` can break where two things happen at once. `hub-model.test.ts` runs a page and a made-up hub in random order:
  try other seeds there, and keep `fake-hub.ts` as slow and as unfair as the real ones.
- **Playwright keeps every tab visible and awake.** A test of a hidden or a frozen tab passes there for the wrong reason: use the
  bare connection in `scripts/smoke-page-stream.mjs`. A tab behind another one still gets only some two frames a second, and
  every click waits for frames: `bringToFront()` first.
- Tests are in `apps/dashboard/test/`, named `*.test.ts`, and run in jsdom with `pnpm --filter @m-control/dashboard test`.
  `pnpm test:unit` runs them too. That script and `typecheck` build the tokens first, because the page compiles
  against their `dist/`. They get no styles, so what something looks like is not tested here:
  `node scripts/smoke-page.mjs --shots=<folder>` measures every layout and writes a picture of each.
- **After a change of how the page looks, run `pnpm ui:shot` and look at the pictures** before you say that it is done:
  one scene of the demo in three windows, dark and light. `--scene=every-status,long-names` has the hard cases, and
  `--place=settings/appearance` another place. Its header has the rest.
- `e2e/` has the journeys that `pnpm e2e` runs (`docs/ai/CODING-GUIDELINES.md` → "Tests"). `board` in `e2e/page.ts` is a page that is
  signed in to a demo hub.
