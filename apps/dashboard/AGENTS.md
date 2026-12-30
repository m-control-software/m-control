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
- **`import './no-eval'` stays the first import of `src/main.ts`.** It has to run before anything
  that makes a schema.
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
- `public/appearance.js` sets the brightness before the first frame, and `src/shell/appearance.ts`
  does it afterwards. Change the two together; `apps/dashboard/test/appearance.test.ts` runs both.
- In CSS, `url()` to a file of `public/` starts with `/`. Without it the build looks for the file and fails.
- No service worker: it would show the page of an older hub.

## Building and testing

- `pnpm build` at the root builds the tokens, then this page, then the hub, which takes a copy of
  `apps/dashboard/dist/browser/`. To see a change in the hub, build both and start the hub again.
- Tests are in `apps/dashboard/test/`, named `*.test.ts`, and run in jsdom with `pnpm --filter @m-control/dashboard test`.
  `pnpm test:unit` runs them too. That script and `typecheck` build the tokens first, because the page compiles
  against their `dist/`. They get no styles, so what something looks like is not tested here:
  `node scripts/smoke-page.mjs --shots=<folder>` measures every layout and writes a picture of each.
