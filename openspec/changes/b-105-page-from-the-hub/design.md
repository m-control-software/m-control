# Design

## Context

[proposal.md](proposal.md) says why and what. This file is written for somebody who knows only the repository: what is
decided and why, what was tried, which file does what, and which traps are known.

What was decided before and is not a choice here: Angular (ADR-0017); the credential in `Authorization: Bearer` and
never in a cookie or an address, the one-time code after `#`, the storage of the browser (B-114, decisions 2, 4 and 10);
the gate before every route (B-114, decision 6); `mctl hub open` asks only a hub that has proven itself and takes the
port from that answer (B-118, decision 7); the stream and its close codes (B-115, #52).

Much of this was tried, on Linux here and on the runners of CI: see [What was tried](#what-was-tried). **A sentence
without "tried" is reasoning or was read.** [Least sure](#least-sure) says for three questions which is which.

## The cut

### What the item has become

| Seam | Where it came from | Sessions |
|------|--------------------|----------|
| The workspace: Angular in the checks of the repo | B-103, the list in the item | 1 |
| The hub serves the page, also installed; the content policy | ROADMAP §3, B-114 decision 6, ADR-0016 | 1 |
| `mctl hub open` and the sign-in of the page | B-114 decision 4, B-118 decision 7 | 1 |
| The client of the stream: reconnect, cursor, another version | B-115, B-113 | 1 to 2 |
| The notices of the hub, and what the page says when the hub is gone | B-119, the owner | 1 |
| The shell: layout modes, navigation, theme, logo, PWA manifest | the item as it was sized | 1 to 2 |
| The tile, tooltips, the kitchen sink, `pnpm look` on it | the item as it was sized | 2 to 3 |

Nine to eleven sessions. The backlog calls two or three an M, and says that an L is split before it starts.

### Recommended: four parts

| | **B-105** The page from the hub, and its sign-in | **B-123** The page follows the stream | **B-124** The shell | **B-125** Tiles and the kitchen sink |
|---|---|---|---|---|
| Size | M (3) | M (2 to 3) | M (2) | M (2 to 3) |
| Waits for | B-102, B-103, B-115, B-118 (all done) | B-105 | B-105 | B-124 |
| `main` afterwards | `mctl hub open` leads to a page that is signed in, from a checkout and from an install | The page is never calm with old data, and tells what was wrong at the start of the hub | The page has its three layouts and both themes, with nothing on the board yet | Every component in every state, checked in every font |
| Verified alone by | The built page in Chrome against the built hub; the gate over raw sockets; an install | A real hub that is frozen, killed, stopped and replaced under a page | The four window sizes, light and dark | `pnpm look` on the kitchen sink |
| Thrown away later | About 40 lines: the one check of the credential, which B-123 replaces | Nothing | The plain page of B-105 | Parts of the specimen of `pnpm look`, as components replace them |

**Why this order.** B-105 comes first because everything else needs a page that a browser can load and sign in. It is
also the part with the most unknowns, and none of them is about looks. B-123 and B-124 touch different folders
(`src/hub/` and `src/shell/`) and can run together. B-125 needs the layout of B-124 to place a tile.

**Why the workspace is not a part of its own.** It would be a part with nothing to see and nothing to verify but
"the checks pass". With a page of one screen behind it, the same work proves that the build reaches a browser.

**Why the sign-in is in the first part and not with the stream.** A page that nobody can sign in to shows only that the
hub answers, which `mctl hub status` says already. With the sign-in, the first part ends with the owner's own browser
as a device of his hub, and B-108 can start to try the kiosk window against it.

### Where every sentence of the item lands

| The item says | Part |
|---------------|------|
| Layout modes chosen by aspect ratio and height (strip, desktop, ultrawide; mobile reserved) | B-124 |
| navigation | B-124 |
| theme switch (system, light, dark) | B-124. Until then the page follows the system |
| tooltips for names that are cut | B-125 |
| a kitchen-sink route showing every component in every state, which `pnpm look` then checks instead of its specimen | B-125 |
| a PWA manifest | B-124 |
| The logo and the version label, with `-dev` for a development build | B-105 for the full logo and the label; B-124 for the symbol on the strip and the one-colour version |
| The logo files come from the owner's brand kit | B-105 and B-124: [The brand kit](#the-brand-kit) |
| From B-114: the page of the sign-in and `mctl hub open` (decisions 4, 6 and 8) | B-105 |
| From B-118: the code only from a proven hub, the address from the port of that answer | B-105 |
| How the page uses the stream is in the description of #52 | B-123. B-105 opens it once, to check the credential |
| The page keeps its old credential until it has a new one | B-105 |
| The page shows each kind in `start.notices` | B-123 |
| `pnpm boundaries` refuses a development package in `vite.config.ts`, `vite/client` types, specs next to the code, an `e2e/` folder and a `@/…` alias. Decide which the dashboard needs | B-105: [decision 2](#2-the-checks-of-the-repo). `e2e/` is left for B-107 |
| The seven findings of the spike | B-105: [decision 2](#2-the-checks-of-the-repo) |
| Playwright tests go into `apps/<app>/e2e/` as `*.spec.ts` | B-107. No part of B-105 adds one: [decision 11](#11-the-page-in-a-real-browser-in-pnpm-verify) |
| A tile that is too low becomes the compact tile; status and time are never cut | B-125 |
| Another version of the contract: the page loads itself again, not in a loop; the same for a message that is not valid | B-123 |
| A client replaces everything with a snapshot, ignores `gone` for what it does not have, keeps a cursor only after it has applied the message | B-123 |
| Done when: the shell renders correctly at all three viewports | B-124 |
| … in a low window (844 × 300, where the spike cut the minutes) | B-124 for the shell, B-125 for the tile, whose minutes were cut |
| … and in both themes | B-124 |
| … and reconnects to the hub on its own | B-123 |
| … a real browser loads `packages/contracts` in the built page | B-105 |

### Who waits for which part

| Item | Waits for, in place of B-105 | Why |
|------|------------------------------|-----|
| B-106 Demo mode | nothing, as today | It needs the stream of the hub only |
| B-107 Playwright harness | B-124, better B-125 | Three viewports need the layouts; a baseline needs something on them |
| B-108 Kiosk and autostart | B-105, B-123 | A page from the installed hub to try the window with; a kiosk that is there before its hub has to connect by itself. O-6 is best after B-125, and works today with `pnpm look --page` |
| B-109 Claude sessions as tiles | B-123, B-125 | The sessions of the stream, and the tile |
| B-111 Settings page | B-123, B-124 | A shared setting reaches the other screens through the stream; the navigation and the theme of this screen |
| B-110 Close Phase 1 | B-105, B-123, B-124, B-125 | |

### The best alternative: three parts

B-124 and B-125 as one part, "the shell with its tiles". One gate less, and the layout is reviewed with something on
it. It is four or five sessions, and its look questions (the navigation, the theme switch, the compact tile in a low
window) come in one proposal. It is the better cut if the owner wants fewer stops more than smaller reviews.

*Rejected:* the shell first, on the dev server with made-up data, and the hub parts after it. The owner would see the
layout soonest, but `main` would have a page that only a developer can open, and the specimen of `pnpm look` shows the
same today.

### One item

Possible, and against the rule of the backlog. One branch of about 4,000 lines; one pull request in which the gate of
the hub, a content policy and the look of a tile are reviewed together; and a proposal that would have to decide now how
a lost connection, a notice and the navigation look, with no page to look at. A fault found late in the workspace would
hold back everything.

## Goals / Non-Goals

**Goals:** the first part of the table: a page that the hub serves from a checkout and from an install, that a browser
signs in to with one command, and that says what is true. Every check of the repo knows the new workspace.

**Non-Goals:** following the stream, the notices, any layout or theme switch, a tile, a route inside the page, a
service worker, a list of devices, Safari and WebView2.

## Decisions

### 1. The workspace

`apps/dashboard`, the package `@m-control/dashboard`: Angular 22.3 as in the spike (`1f388e3`), standalone components,
no zones (`provideZonelessChangeDetection`), built with `@angular/build:application`.

- **No router yet.** The page has one screen. B-124 adds the router **with the place after `#`** (`withHashLocation`),
  so that the hub serves a fixed list of files and no path has to fall back to the page: see decision 4. Tried: a
  lazy route under the content policy.
- **Styles are global files, never the `styles` of a component.** Angular puts the styles of a component into the page
  as a `<style>` element, and the content policy refuses that (tried: the style was not applied). The spike had its
  CSS in files too. `angular.json` gets `"inlineCritical": false`, because that option writes an inline event handler.
  A binding such as `[style.width.%]` or `[style.--x]` is fine (tried).
- **The tokens come by an `@import` in CSS:** `@import '@m-control/tokens/tokens.css'` in `src/styles.css`. The build
  copies the 16 font files into `media/` (tried: 372 kB). The licence of the fonts goes with them, as the guide of the
  tokens asks: an asset from `node_modules/@m-control/tokens/fonts/OFL.txt`. A path above the workspace is refused by
  Angular (tried).
- **`extractLicenses` stays on.** The build writes `3rdpartylicenses.txt` next to `browser/`, and the page folder gets
  it: an installed version hands out Angular, RxJS and zod inside of the page.
- **Tests are in `apps/dashboard/test/` and run with `ng test`,** on Vitest with jsdom (tried: 7 s here, 3 to 4 s on
  the runners). All of them, also those without a component, so that one sentence says where a test of the dashboard
  runs.
- **Sizes need a layout.** The sizes of the tokens exist only inside of `[data-layout]`. Until B-124 chooses one by the
  window, the page has `data-layout="desktop"`.

### 2. The checks of the repo

What the item lists, and what to do with each. The spike's own changes are marked "SPIKE B-103" in `1f388e3`.

| What | Decision |
|------|----------|
| A development package in `vite.config.ts` | Not needed: Angular has `angular.json`. **`eslint.config.mjs` of the app imports `angular-eslint`,** so `scripts/boundary-rules.mjs` counts `[^/]+\.config\.m?[jt]s` at the top of a workspace as development code, as the spike did |
| `vite/client` types | Not needed |
| Specs next to the code | No. Tests are in `test/`, as everywhere |
| An `e2e/` folder | Not in this part: no file would be in it. B-107 allows it with its first spec |
| A `@/…` path alias | No. Relative imports; the app is small |
| `eslint src test` does not reach config files | The `lint` script of the app is `eslint .` with the ignores of the root config. `test/eslint-config.int.test.ts` and `test/format-script.int.test.ts` read the scripts of every workspace: run both first, they say what they expect |
| `ng test` | A script `test` in the app. The root project `unit` leaves out `apps/dashboard/test/**`, and `test/test-projects.int.test.ts` knows that folder, both as in the spike. `pnpm test:unit` runs Vitest and then `pnpm --filter @m-control/dashboard run test`, so `verify` needs no new step for it |
| The old package manager in `pnpm-lock.yaml` | `test/package-manager.int.test.ts`, "is named in history only": allow the names of Angular's own packages that carry it, by name, and nothing else. Look at what the spike changed there |
| DOM types | The root `tsconfig.json` excludes `apps/dashboard`. The app checks its own sources and tests with `ngc -p tsconfig.json --noEmit` in its `typecheck` script |
| `packages/contracts` as ESM | Done since B-113: the package is `"type": "module"`. Angular's build takes its `dist/` as it is (tried, with the real package) |
| CSS from another package in a `.ts` file | Never: only `@import` in CSS |
| `allowBuilds` | The four of the spike, set to `false`, with the reason: `@parcel/watcher`, `esbuild`, `lmdb`, `msgpackr-extract`. The build works without their scripts (the spike; here with npm, which runs none either) |
| `pnpm build` | The tokens and the page before the hub: core and contracts, then tokens, then the dashboard, then `mctl` and the hub. `packages/tokens/AGENTS.md` loses its sentence about not being built |
| `pnpm raw-values` | Already looks at `apps/dashboard`. It does not read `.svg`, so the logo files pass |
| Prettier | `.angular/` and `dist/` are ignored. `format` of the app covers `src`, `test` and its config files, `.html` too |

### 3. How the hub gets the page

**The page is a folder next to the bundle of the hub, `apps/hub/dist/bundle/page/`, and the hub reads all of it into
memory when it starts.**

| | **A folder, read at the start (chosen)** | Inside of the one file of the hub | Read from the folder on request |
|---|---|---|---|
| The hub runs without its version folder | Yes, after its start | Yes | **No.** This is what `apps/hub/AGENTS.md` forbids |
| The installer | **No change:** it copies the whole bundle folder already, with a hash for every file, so a damaged page is repaired like a damaged bundle | No change | No change |
| The build | The `build` script of the hub copies `apps/dashboard/dist/browser/` and `3rdpartylicenses.txt` there, after `ncc` | A generated source file with about 1 MB as text, which TypeScript, ESLint and `ncc` then read | As chosen |
| A page that is missing or broken | The hub says so and runs: see below | Cannot be | |
| A developer changes the page | Build the page, start the hub again | Build the page and the hub | |

- **A hub without a page still starts.** It is also what the hooks and `mctl` talk to, so a missing folder must not take
  it away. It writes one line to its log, and answers `/` with 503 and a text that says how to get a page: `pnpm build`
  in a checkout, the installer otherwise. `mctl hub open` then opens that text, which is the honest result.
- **The build fails when the page is not built,** with a message that says to run `pnpm build` from the root. So only a
  folder that was deleted later is "missing".
- The hub reads the folder with every folder below it (`media/`, `brand/`), about 22 files and 1 MB (tried).

### 4. What the hub answers outside of `/api`

**Exactly `/` and the files of the page folder, by their names. Nothing else.** An unknown path stays what it is today:
401 without a credential, 404 with one. So a stranger learns which files the page has, which the page says anyway, and
nothing about routes. `/index.html` is not answered: the page has one address (tried in the prototype).

**A deep link** is `http://127.0.0.1:<port>/#/settings`: the part after `#` never reaches the hub. That is why the
router of B-124 uses it.

| | **A fixed list, and places after `#` (chosen)** | Every path outside of `/api` answers the page |
|---|---|---|
| The gate | One rule more: see below | A rule for "everything else", in front of the rule "unknown is 401" |
| What a stranger learns | The names of the files | The same |
| A mistyped address | 401, as today | The page, which then has to say "no such place" |
| The code of the sign-in | After `#`, next to the place | After `#` |

**The gate** (`apps/hub/src/domain/gate.ts`) gets one more kind of route, next to a scope and `public`:

| Kind | Checked | For |
|------|---------|-----|
| `page` (new) | The address (`Host`, target) and nothing else | `GET /` |
| `public` (as today) | The address, then `Origin` and `Sec-Fetch-Site` | The files of the page, the health, the sign-in |

- The page itself has to pass without the second check: a browser that comes from a local file or a link sends
  `Sec-Fetch-Site: cross-site` (tried by B-114, and on Windows here). Its files are asked by the page, so they come
  with `same-origin` and pass as any public route (tried: script, style, module, font, icon).
- **`decide()` stays the one place.** `api.ts` registers one function for each file and puts it into `routeOf` with
  its kind, exactly as for a route of the contract, so the gate checks the function that Hono is about to run. Do not
  add a middleware in front of the gate, and no `serveStatic` of Hono: it reads from the disk on request.
- **The page and its files are no routes of the contract,** and the delta of `hub-api` says so: what the
  specification says of a route, its scope and the shape of its answer does not apply to them, and the 503 of a hub
  without a page (decision 3) is the one answer that is neither a shape nor an error of the contract. The kind `page`
  is a word of the gate, not a third value next to a scope and `public` in the contract.
- The files are not in `ROUTES` of the contracts: they are not part of what a client is written against, and the
  test there that names the two public routes stays as it is. A test of the hub lists what is answered without a
  credential instead.
- `GET` and `HEAD` only (tried: Hono answers `HEAD` from the same function). A `POST` to `/` is 401, as any unknown
  route.

**Headers,** on every file:

| Header | Value | Why |
|--------|-------|-----|
| `Cache-Control` | `no-cache` | A browser asks the hub every time, so a hub that was just replaced never shows the page of the one before. On this machine the question costs less than a millisecond |
| `ETag` | A digest of the content | The answer to that question is 304 without a body (tried) |
| `X-Content-Type-Options` | `nosniff` | A file is what its type says |
| `Referrer-Policy` | `no-referrer` | The page links nowhere today; a link added later says nothing of the hub |
| `Cross-Origin-Resource-Policy` | `same-origin` | Another site cannot load a file of the page as its own script or image |

And on `/` alone the content policy of decision 5 and `X-Frame-Options: DENY`.

- **One rule for the cache, and no pattern for names.** Angular puts a hash into the names of its scripts and styles,
  and such a file could be kept for a year. That saves nothing here, and a rule that reads names can take a file for
  hashed that is not.
- **No compression.** The page is 1 MB, read from memory on the same machine. Phase 7 decides again, for a device
  elsewhere, together with the names with a hash.
- **No service worker.** It would keep a page across an update of the hub, which is the one thing that must not
  happen, and the page is of no use without its hub. An install as an app (B-124) does not need one in Chrome since
  112, read in [Chrome's notes](https://developer.chrome.com/blog/update-install-criteria); B-124 tries it.
- `Cross-Origin-Opener-Policy` was tried and left out: it protects against nothing in the table of B-114, and WebKit
  writes a warning for it on every load.

### 5. The content policy

On the page itself, as a header:

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self';
manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none';
require-trusted-types-for 'script'; trusted-types angular
```

Tried with a built Angular 22.3 page in Chrome 159, and in the WebKit of Playwright: the page starts, signs in and
opens the stream, and the browser reports nothing.

- **`connect-src 'self'` covers the WebSocket** of the same address (tried in both).
- **No inline script and no inline style, ever.** So: styles in files (decision 1), and B-124 sets the theme before
  the first paint with a small script **file** in the head (`<script src="theme.js">`, not `defer`), tried here. An
  `autoCsp` of Angular or a nonce would let inline code in again, and a nonce needs a new page for every request.
- **No `data:` address,** also not for a small image (tried: refused). Icons are files or inline SVG elements in a
  template.
- **zod has to be told not to try `new Function`.** It tries once when an object schema is *made*, and the contracts
  make theirs when the package is loaded. The policy refuses that; zod then works without it, but with Trusted Types
  the browser writes an error each time (tried). So `src/no-eval.ts` calls `z.config({ jitless: true })`, and
  **`src/main.ts` imports it in its first line, before anything that imports the contracts** (tried: clean). The
  check of decision 11 fails when a browser reports anything, so it notices when somebody sorts that import away.
- **One copy of zod.** The dashboard declares zod with the range of the contracts. With two versions the page had two
  copies, 1.02 MB in place of 562 kB, and the switch above reached only one of them (tried, by accident).
- **Untrusted text is never HTML.** Angular escapes what `{{ }}` shows. `[innerHTML]` and `bypassSecurityTrust…` are not
  used; the lint rule for the first comes with the first component that could want it.
- `frame-ancestors 'none'` and `X-Frame-Options: DENY`: a page in a frame of another page showed nothing (tried).

### 6. The trial of a version, and the installer

- **`--check` reads the page folder of its own version and tries it:** `/` is answered with 200 and the policy, every
  file that the page names with `src` or `href` is in the folder, and a file of the page is refused for a foreign
  origin. A version whose page is missing or incomplete is never switched to. It still opens no port, takes no lock and
  touches nothing in the state folder; `apps/hub/AGENTS.md` now says "no file outside of its own version".
- The hub that *runs* is more forgiving than the trial, on purpose (decision 3): the trial keeps a broken version out,
  and the hub that is already there must not die of a folder that somebody deleted.
- **The installer does not change** (decision 3). `scripts/smoke-install.mjs` asks the installed hub for `/` and for
  the files it names, also after a rollback to a version with a page.
- **A rollback to a version from before this change** leads to a hub without a page. `mctl hub open` of that version
  does not exist; the browser gets 401 for `/`, as it always did.

### 7. `mctl hub open`

```
mctl hub open                    open the dashboard in the default browser
mctl hub open --at=<address>     the same, for a page that a dev server serves on this machine
mctl hub open --no-browser       only write the file, and print its path
```

1. It asks for the code with `askHubForSecret(stateDir, 'code')` of `core`, which asks only a hub that has proven
   itself in the same call. The address is `http://127.0.0.1:<port of that answer>/`. Never the default port, the
   variable or a status (B-118, decision 7).
2. It writes **`<state folder>/open.html`** with mode 600: a page of four lines that leads to
   `<address>#code=<code>` by `<meta http-equiv="refresh">`, without a script.
3. It opens that file with the program of the system for it, and says what it did.

**Why a file, on both systems.**

| | **A file that leads on (chosen)** | The address as an argument |
|---|---|---|
| The code on a command line | Never: the command line has the path | **On Linux every user can read it.** On Windows other users cannot, as far as is known; not tried |
| Opens the default browser | Linux: tried by B-114 in Chrome. **Windows: tried here** on a runner, with Edge as the default | Windows: tried here too |
| When it goes wrong | Visibly: a `.html` that is bound to an editor opens there, and the message says what to do | Invisibly |
| One way for both systems | Yes | No |

- **Windows:** `%SystemRoot%\System32\rundll32.exe url.dll,FileProtocolHandler <file>`, with `windowsHide`. Tried on
  `windows-latest` (run 52720792469): the page arrived with the whole part after `#`, and the launcher ended after
  80 ms with 0. `cmd /c start "" "<file>"` works too and needs quoting. **`explorer.exe <address>` did not open
  anything** and ended with 1.
  **Corrected while building:** it is `rundll32.exe shell32.dll,ShellExec_RunDLL <file>`. `url.dll` is from before
  Unicode: for a folder with a letter that the code page of the system does not have, such as `Michał` on an English
  Windows, it opened nothing and ended with 0. `shell32.dll` opened the file in all nine folders that were tried on
  `windows-latest` (run 52740321813), with spaces, `%`, `&`, `#` and Japanese among them.
- **Linux:** `xdg-open <file>`. It can stay until the browser ends, so it is started on its own (`detached`, no pipes,
  `unref`), and `mctl` waits two seconds at most for an early end with an error.
- **Who deletes the file.** Its code dies with its first use, or after 60 seconds when the browser was signed in
  already and did not use it (decision 8). So the file is harmless after a minute at the latest, before anybody could
  tidy it. It has one fixed name, so there is never more than one. `mctl hub open` writes over it, and
  `mctl hub start` and `mctl hub stop` remove one that is left. Nothing waits for the browser.
- On Windows the file has the rights of the state folder, as `devices.json` has (B-114): only the user in the default
  place.
- **Chrome keeps the address with the code in its history** (B-114). In a browser that signs in with it, the code is
  spent by then. **In a browser that is signed in already it is not** (decision 8): the code stays good for up to 60
  seconds, in the history and in the file.
- **That is accepted.** The history of a profile and the file can be read by this user alone, and a program of this
  user needs neither: it can ask the local channel for a code of its own, at any time (B-114, decision 1: nothing
  stops it). Another user can read neither. After a minute both hold a dead code. The other way, to spend the code
  all the same, would add a device with every `mctl hub open`, also at every logon of a kiosk, to close a minute
  that is open to nobody new. The hub keeps eight open codes at most, so opening often piles up nothing.

**The two options.**

- `--at=<address>`: the file leads to that address in place of the hub's own. Only `http://127.0.0.1:<port>` and
  `http://localhost:<port>` are taken; anything else is refused with a message. It is for `ng serve`, whose page has
  an origin and a storage of its own (B-114, decision 8). The code is still the hub's, and still after `#`.
- `--no-browser`: write the file, print its path on standard output, exit with 0. For a machine without a desktop, for
  the kiosk of B-108, which opens it in a window of its own, and for the check of decision 11. The path is no secret.

**What it says, and its exit codes.**

| Case | Says | Exit |
|------|------|------|
| The file was handed to the system | That the dashboard opens in the browser, and: "Nothing opened? Open this file in your browser within a minute:" and the path | 0 |
| No hub runs | That none runs, and `mctl hub start` | 1 |
| Another program has the place of the hub, or a hub from before the proof | The text of B-118 (`foreignHub()`), and no browser | 1 |
| The hub starts or stops at this moment | It waits, within the limit of three seconds, then says so | 1 |
| The hub is older than this command (`UNKNOWN_COMMAND`) | That this hub cannot hand out a code, and how to replace it | 1 |
| The system has no program for it, or that one failed at once | The same sentence with the path | 1 |

*Rejected:* that `open` starts a hub when none runs. `start` has a dozen ways to fail, each with its own text, and
B-108 needs "start, then open" at logon anyway and decides it there. *Rejected:* an option that prints the address with
the code: a code in a terminal is in its scrollback, and in a log when somebody pipes it.

### 8. The page

One screen, described in question 3 of the proposal. What it does when it loads, in this order:

1. **It takes a code out of the address** (`#code=…`) and removes it from the address bar with
   `history.replaceState`, before anything else can read it.
2. **It asks the hub who it is, when it has a credential:** it opens the stream, sends `hello` with that credential
   and no cursor, and waits five seconds at most for the first message.
   - `start` → signed in. The page closes the stream again. **A code that came with the address is not spent:** it dies
     after a minute. So `mctl hub open` on a browser that is signed in adds no device, and a kiosk can run it at every
     logon.
   - Closed with 4401 → the credential is not known to this hub.
   - Anything else, or nothing in time → the hub does not answer. The page says so and does nothing more.
3. **It trades a code only when it is not signed in:** `POST /api/sign-in`, the answer read with `SignedIn` of the
   contracts. Only after that answer it replaces the credential that it had.
4. It says how things are.

| State | What the page says, in words like these | Keeps |
|-------|------------------------------------------|-------|
| Signed in | "Signed in." and since when, by the time that the page noted at its sign-in | The credential |
| No credential, no code | "Not signed in. Run `mctl hub open` in a terminal." | — |
| The credential is not known, no code | The same, and that this browser was signed in before | **The old credential** |
| The code was refused (401) | "That code is used up or older than a minute. Run `mctl hub open` again." | The old credential, if there is one |
| The hub signs nobody in (another error of the sign-in) | That the hub could not sign this browser in, and that `mctl hub status` says why | The old credential |
| The hub does not answer | "The hub does not answer. Start it: `mctl hub start`" | The old credential |

- **The old credential is never deleted by the page,** only replaced. After a start in which the hub could not open
  `devices.json`, it knows no browser; after the next good start, the old credential works again (B-114, "What was
  found while building"). A page that had deleted it would have added a device for nothing.
- **Where it is kept:** `localStorage`, one key, `m-control.credential`, with the credential, the `device` of the
  answer and the time of the sign-in by the clock of the browser. The storage belongs to the origin, so the installed hub, the hub of a checkout and a dev server each have
  their own without any code for it (B-114, tried there).
- **The credential is in no address, no log, no error and no title.** The page never writes it to the console.
- **The page uses the address that it came from** for every request, a path for `fetch` and `location.host` for the
  stream, never a fixed port and never `localhost`. That is what makes it work behind the dev server too.
- **What B-123 replaces:** step 2. It keeps the stream open and decides by its close codes. The states and their words
  stay.

### 9. The version on the page

**The hub writes its own version into the page when it reads it:** `src/index.html` has
`<meta name="m-control-version" content="%M_CONTROL_VERSION%">`, and the hub replaces that text once, before it
computes the `ETag`. The page shows what the tag says. A hub of a checkout has `0.4.0-dev` as its version already
(`describeInstallation()`), so the label says `-dev` there by itself. Behind `ng serve` nobody replaces it, and the page
shows "dev server".

| | **The hub writes it into the page (chosen)** | A route `GET /api/about` | A field in `start` of the stream |
|---|---|---|---|
| A change of the contract | No | Yes: a route, a shape, a version | Yes |
| Before the sign-in | Shown | Not shown | Not shown |
| Who can read it | Whoever can load the page | A device with `status` | The same |

The health says nothing of the version on purpose (B-114). The page does now, to the same people who can read the
names of its files, which change with every version. B-111 can still add a route for its About page.

### 10. The files of the brand kit, in this part

`apps/dashboard/public/brand/logo-on-dark.svg` and `logo-on-light.svg`, shown by `<img>` with the one that fits the
ground (`prefers-color-scheme`, since the page follows the system). `public/favicon.ico` and `public/favicon.svg`,
linked in `src/index.html`: every browser asks for `/favicon.ico` by itself, and gets 401 without it (seen in every
trial). The whole list is in [The brand kit](#the-brand-kit). **None of it is committed before the owner has answered
question 2.**

### 11. The page in a real browser, in `pnpm verify`

**One new step, `smoke-page`, after `build`:** `scripts/smoke-page.mjs` runs the built bundles in a throwaway home, as
`scripts/smoke.mjs` does, and opens the page in the installed Chrome with `playwright-core`, which the repo has for
`pnpm look`. It downloads no browser. Like `look`, the step needs Chrome and says so when there is none
(`LOOK_CHROME` names another one).

What it does: `mctl hub start`; `mctl hub open --no-browser`; Chrome opens the file that was printed; the page says
that it is signed in; the address has no code; `devices.json` has one browser. Then the same again in the same
browser: still one browser. Then a page of another origin with the dashboard in a frame: nothing is shown. **It fails
when the browser reports anything at all** on the console or as a broken policy. That the contracts were loaded is
shown by the sign-in itself: the page reads the answer with `SignedIn`.

- **The page has to come from the hub.** A page that a test hands in under the address of the hub (`route.fulfill`)
  is not "on this machine" for Chrome, and its WebSocket to `127.0.0.1` is refused with
  `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS` (tried). The real page is not affected: it is loaded from `127.0.0.1`.
- **Why not Playwright's own test runner.** That is B-107, with its config, its folder and its rules for baselines.
  This step is one script of about 120 lines, in the form that `look` and `smoke` have.
- `mctl hub open` with a browser of the system is tested on Linux with a `xdg-open` of the test first in `PATH`, and
  on Windows by the function that builds the command, with the run above as the evidence that the command works. One
  line for O-15 asks the owner to run `mctl hub open` once on his machine.

### 12. Devices only grow (B-126)

Every sign-in adds an entry to `devices.json`, and nothing removes one (#52, "Found on the way"). B-114, decision 5,
said: with the first client that stays, B-105 or B-202.

**Not here.** A removal needs two commands on the local channel and two of `mctl`, the end of the stream of the removed
device, and **a change of the contract**: the topic `devices` has `changed` and no `gone`, so no screen could be told
(`packages/contracts/src/stream.ts`). That is an item of its own, suggested as **B-126 · List and remove devices** (S),
after B-105 and before B-110.

What this part does about the growth: a browser that is signed in does not spend a code (decision 8), so only a new
browser, a cleared storage and a lost list add an entry. That is a few hundred bytes each (B-114).

## What the first part forces on the later ones

Found or decided here, so that the proposals of B-123, B-124 and B-125 start from it.

**B-123, the stream.**

- **The hub needs no heartbeat while it and the browser are on one machine.** See [A laptop that sleeps](#2-a-laptop-that-sleeps-with-a-dashboard-open).
  The page asks `GET /api/health` on a timer and whenever it has reason to doubt, and shows that the hub does not
  answer after two seconds without one. No change of the contract.
- **A page of another version** notices it in `start.contractVersion`, and now also in the health. Loading itself again
  brings the new page for certain, because nothing is cached (decision 4). "Not in a loop": remember in
  `sessionStorage` which version the page loaded itself for, and say so when the same one comes again.
- **A closed notice.** The contract gives a run of the hub no name, so a page cannot tell "the notice that I closed"
  from "the same kind again after another start". The honest rule: closed stays closed while the stream goes on from
  its cursor (`resumed: true` is always the same run), and after any snapshot the page shows what the hub reports. If
  that tells too often, the contract needs the time of the start in `start`.
- **How a lost connection and a notice look** is not in `docs/design/`. Both are questions for the owner in the
  proposal of B-123.
- **Close the old stream before a new one is opened.** The hub allows 64, and a stream that hangs counts until the hub
  notices.

**B-124, the shell.**

- Places after `#` (decision 4), the theme by a script file in the head (decision 5), no service worker (decision 4).
- **The manifest of the kit** has the dark brand colour twice, which is the ground of the theme Signal and not of the
  default theme Panel. A manifest is one file and cannot follow a theme. Which colour it has, and whether a test
  compares it with the tokens, is a question of B-124.
- The one-colour logo for alert colours and for Signal: the kit has no file for it. A CSS mask over the symbol was not
  tried.
- The window title of an installed app and `theme-color` follow the theme only through the page.

**B-125.** `pnpm look` draws its specimen from a string in memory under a made-up address. The kitchen sink is a place
in the real page, so `look` has to load the built page, from a small server of its own or from a hub. That is the
larger half of that part.

## Least sure

### 1. WebView2 and Safari

Neither can be run here. **WebView2** is the Chromium of Edge, updated by Windows, so what Chrome 159 does is what it
does, with these differences that were read and not tried:

| | Read | Matters for |
|---|------|-------------|
| Storage | A host program gives WebView2 a folder for its data. It shares nothing with Edge or Chrome ([Microsoft](https://learn.microsoft.com/microsoft-edge/webview2/concepts/user-data-folder)). The default place is next to the program, and often not writable | B-108: the kiosk is a browser of its own, so it signs in once, with `mctl hub open --no-browser` and its own window. Its data folder has to be in the state folder or the profile of the user |
| The default browser | `mctl hub open` never reaches a WebView2 window | B-108 uses `--no-browser` |
| CSS of `packages/tokens` | `light-dark()`, `@property`, `cqh`, `size-adjust`, `text-box: trim-both`: all in Chrome 159 (tried on the runners) | — |
| An install as an app (the manifest of B-124) | A matter of a browser. A window of WebView2 is made by its host program and reads no manifest | — |
| A WebSocket to `127.0.0.1` from a page of `127.0.0.1` | Allowed: the newer check of Chromium is about a page that is *less* local than what it asks ([Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access)). Tried in Chrome, not in WebView2 | B-108 has to load the page from the hub, never from a file or a string |

**Safari** matters from Phase 7 on, for a device elsewhere. What was done now: the whole flow of this part ran in the
WebKit of Playwright (27.2), which is the engine and not the browser. It has `text-box`, `light-dark()`, `cqh` and
`@property`, reported nothing under the policy of decision 5, and connected the stream.

- **Worth deciding now: nothing that costs code.** The decisions above use nothing that only Chromium has.
- **Worth knowing for B-703:** Safari deletes what a script has stored for a site after seven days in which the site
  was not used, unless the page was added to the home screen. A credential in `localStorage` would be lost on a phone
  that looks at the dashboard once a week. It is one more reason for the keys of Phase 7.
- **Not worth it yet:** WebKit in CI. It would install here and on both runners, but on Ubuntu its system packages took
  24 s, 29 s and once 701 s. It finds faults of the engine, not of Safari on a phone: touch, the home screen and the
  seven days cannot be tried with it. B-107 decides for its harness; the advice is Chromium only until Phase 7.

### 2. A laptop that sleeps with a dashboard open

Tried with the real hub of this branch, Chrome 159, and a page of the hub's origin with a stream and a question for the
health every five seconds, limited to two seconds.

| What happens | The stream, as the page sees it | After 1 s | After 10 s | After 60 s | Afterwards |
|---|---|---|---|---|---|
| **The hub is frozen** (`SIGSTOP`) | Open, and silent | Nothing | Open. One question failed after 2 s | Open. Eleven failed | Goes on as if nothing was; nothing closes |
| **The packets are dropped** (a rule of the firewall for the port) | The same | Nothing | The same | The same | The same |
| **The hub is killed** | Closed with 1006 within a second | Closed | A question fails in 10 ms | | A new hub on the port knows the credential; the old cursor gets a snapshot |
| **`mctl hub stop`** | Closed with 1001, clean | Closed | | | |
| **Both frozen for 20 s,** as a machine that sleeps | Open | | | | Open. A timer of one second saw one jump of 20 s; the first question was answered at once |

- **What the hub does** (`apps/hub/src/adapters/stream-ws.ts`): it sends no ping. It closes a stream when the first
  message is missing after 2 s, when more than 1 MB waits for a reader, and when it stops; it allows 64 streams. None of
  this notices a page that is gone without a word, until the hub next writes to it.
- **The hub sends nothing by itself** on a quiet stream, and a page cannot send after `hello` (the hub closes it for
  that). So a stream that hangs looks exactly like a quiet one, for as long as it hangs. **Only the page can find
  out,** by asking over a second connection.
- **On one machine, the question for the health is enough.** A connection on loopback cannot be dead while the process
  behind it answers on the same port. So: ask every five seconds while the page is shown, at once when the page is
  shown again (`visibilitychange`), when the browser says `online`, and when a timer comes much later than it should;
  after two seconds without an answer, the page says that the hub does not answer, and since when. That is "never lie by
  looking calm" within seven seconds, without a change of the hub.
- **What the page of B-123 then shows,** for the first two rows of the table: after 1 s what it showed before, because
  nothing can be known yet; after 10 s and after 60 s that the hub does not answer, and since when, with everything
  that it still shows marked as old. How that looks is a question for the owner in B-123.
- **Sleep itself is harmless here,** because the hub sleeps with the browser. What matters after it: every age on the
  page is counted from the clock (`Date.now()` against the time in the message), never by adding up ticks.
- **Reasoning, not tried:** `visibilitychange` and `online` on a real machine that wakes up; a tab that Chrome has put
  to sleep. A hidden page may get its timers once a minute
  ([Chrome](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)), which is why the page asks at once when it is
  shown again and does not trust a timer for that.
- **What B-123 has to prove:** the four rows above as tests, with a real hub that is frozen and killed under a real
  page, and the row "both frozen" by the owner once: close the lid for a minute (a line for O-15).
- **A heartbeat is a change of the contract, and Phase 7 will need it.** A device elsewhere reaches the hub through a
  transport that can lose a stream and still answer a new request. Then the hub has to send a message on a quiet
  stream, which is a new kind of message and a new version. B-702 decides it with the transport. Nothing built now
  makes that harder.

### 3. The time of CI

Measured, not estimated: a temporary workflow on this branch, run 52716759672, three jobs on each system; removed
again. It opened one page at four window sizes, light and dark, with a screenshot each, and built a small Angular
application with one component test.

| Seconds, three runs | `windows-latest` | `ubuntu-latest` |
|---|---|---|
| `pnpm install` of today's lockfile | 4, 5, 6 | 2, 2, 2 |
| The page test in the Chrome of the runner, first start | 8, 9, 8 | 10, 11, 4 |
| The same, second start | 3, 3, 2 | 2, 2, 3 |
| Download Playwright's Chromium | 16, 18, 16 | 9, 8, 9 |
| The page test in the downloaded one | 4, 6, 4 | 2, 2, 1 |
| Download WebKit (on Ubuntu with its system packages) | 5, 4, 6 | 29, 24, **701** |
| The page test in WebKit | 2, 2, 2 | 8, 6, 6 |
| Install Angular's packages (300, with npm, no cache) | 22, 24, 21 | 14, 15, 17 |
| `ng build` | 7, 7, 5 | 4, 4, 4 |
| `ng test`, one component | 3, 4, 4 | 3, 3, 3 |

- **The Chrome of the runner costs nothing to get** and is as fast as a downloaded one after its first start. `look`
  runs before `smoke-page` in the same job, so that first start is paid already. A downloaded browser costs 16 to 18 s
  on Windows in every job that uses it, and is two versions ahead of what users have (161 against 159).
- **What this part adds:** the larger install, the build, the tests, lint and type check of the app, and the page
  step. From the rows above about 40 to 60 s on the Windows job "checks" and 30 to 40 s on Ubuntu. Lint and the type
  check of the app were not measured.
- **Where it runs:** `smoke-page` is a step of `verify`, so it is in the Ubuntu job and in "checks" on Windows by
  itself; `test/agent-config.test.ts` keeps the jobs and the steps in line. No fourth Windows runner.
- **What B-107 needs to know:** a suite in `@playwright/test` with the Chrome of the runner (`channel: 'chrome'`) pays
  nothing for a browser. If it takes Playwright's own, add 16 to 18 s on Windows for each job, or a cache.
- **The implementer measures again** with the real app, and puts the seconds of the new step into its commit message,
  as `AGENTS.md` asks.

## What was tried

On Linux, Node 24.24, Chrome for Testing 159 without a window, Angular 22.3.4 with `@angular/build` 22.3.2, zod 4.6.7,
the hub and the contracts of this branch (contract version 4). Small programs under `/tmp`, and one copy of the
repository there with a prototype of decisions 3 and 4, about 50 lines. Nothing of it is on the branch.

| Tried | Result |
|-------|--------|
| A built Angular page under the policy of decision 5, served from memory | Starts. A style of a component is refused and not applied; global styles, style bindings, a lazy route after `#`, a script file in the head and a WebSocket to the same address pass. A `data:` image is refused |
| zod under that policy | One refused `new Function` when the first schema is made; with Trusted Types an error on the console. None after `z.config({ jitless: true })` in a module that is imported first |
| Which headers Chrome sends for the files of a page | The page: `Sec-Fetch-Site: none`, or `cross-site` when it comes from a file. Scripts, styles, fonts, the icon: `same-origin`. Modules also `Origin`, the page's own. The WebSocket: `Origin`, no `Sec-Fetch-Site` |
| **The prototype:** the real hub with the kind `page` in the gate and the page folder read at its start, and a built Angular page that uses the real contracts | From a file with mode 600 to the page, the sign-in, `start` and `snapshot` of the stream, in Chrome and in WebKit. The address has no code afterwards. A second visit asks again and gets 304 |
| The same hub, asked as a stranger | `/` 200; an unknown path and `/index.html` 401; a file with a foreign `Origin` or `cross-site` 403; `HEAD /` 200; `POST /` 401; the page in a frame of another page shows nothing |
| A page that the test hands in under the address of the hub | Its WebSocket is refused by Chrome (local network access). Its `fetch` is not |
| `ng serve` with the proxy of B-114, decision 8 | Angular 22.3 hands the options on: a page of the dev server signed in with a code and got the stream. A request marked `cross-site` got 403 through the proxy |
| The tokens by `@import` in CSS, and the licence of the fonts as an asset | 16 fonts in `media/`; the asset works from `node_modules/@m-control/tokens`, and not from a path above the app |
| A frozen hub, dropped packets, a killed hub, a stop, both frozen | The table in "A laptop that sleeps" |
| On `windows-latest`: five ways to open the default browser | The table in decision 7 |
| On both runners: a page test in three browsers, and Angular's install, build and test | The table in "The time of CI" |
| WebKit of Playwright in this environment | Installs and runs |

**Only read, not tried:** that WebView2 behaves as Chrome 159; that Chrome installs a page as an app without a
service worker; that other users on Windows cannot read a command line; Safari's seven days.

## The brand kit

The kit has 16 files and two texts for a developer. No file of it is in this
branch or in the pull request. A yes below is what would be committed **after the owner's answer to question 2**, in the
part that uses it, to `apps/dashboard/public/` under the same name.

| File | Size | For | In | Part |
|------|------|-----|----|------|
| `brand/logo-on-dark.svg` | 1,953 bytes | The full logo on a dark ground | **Yes** | B-105 |
| `brand/logo-on-light.svg` | 1,953 | The full logo on a light ground | **Yes** | B-105 |
| `brand/mark-on-dark.svg` | 414 | The symbol, for the strip | **Yes** | B-124 |
| `brand/mark-on-light.svg` | 414 | The same on a light ground | **Yes** | B-124 |
| `favicon.ico` | 15,086 | The icon of the tab, 16, 32 and 48 px. Every browser asks for it by itself | **Yes** | B-105 |
| `favicon.svg` | 370 | The same for browsers that take a vector | **Yes** | B-105 |
| `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png` | 266, 362, 678 | The same three sizes as single files | No | The `.ico` has all three, and the `.svg` serves the rest |
| `site.webmanifest` | 712 | What an install as an app is called and looks like | **Yes, changed** | B-124. Its start address and scope are relative and fit the root as they are. Its two colours are fixed: see "What the first part forces" |
| `icons/icon-192.png`, `icons/icon-512.png` | 2,436 and 7,583 | The icon of the installed app | **Yes** | B-124, with the manifest |
| `icons/maskable-192.png`, `icons/maskable-512.png` | 1,018 and 3,348 | The same with room for a system that cuts a shape out | **Yes** | B-124 |
| `apple-touch-icon.png` | 1,062 | The icon on the home screen of an iPhone or iPad | No, not yet | Phase 7 brings the first such device |
| `safari-pinned-tab.svg` | 240 | One-colour shapes, for a pinned tab in Safari on a Mac | No | No such device before Phase 7. If B-124 wants one-colour shapes for the logo on alert colours, it asks again |
| `head.html` | 465 | The lines for the head of a page | No | Its lines for the two icons go into `src/index.html`, and the one for the manifest with B-124. Its fixed `theme-color` does not: the page takes that from the tokens |
| `README.md` | 1,217 | How to use the kit | No | What matters of it is in this table |

What changes in what goes in: nothing in the images. The manifest only in B-124. All paths stay relative to the root,
where the hub serves the page.

## Layout

```
apps/dashboard/
  package.json  angular.json  tsconfig.json  eslint.config.mjs  proxy.conf.json  AGENTS.md  CLAUDE.md  .gitignore
  public/           favicon.ico, favicon.svg, brand/logo-on-{dark,light}.svg     (after question 2)
  src/index.html    the head: icons, the tag for the version
  src/main.ts       imports ./no-eval first, then starts the application
  src/no-eval.ts    tells zod not to try `new Function`
  src/styles.css    @import of the tokens, and the styles of the one page
  src/app.ts        the one component: logo, version, what is true, what to do
  src/hub/code.ts         the code of the address, taken out of it
  src/hub/credential.ts   the one key in localStorage
  src/hub/sign-in.ts      POST /api/sign-in, read with SignedIn
  src/hub/who-am-i.ts     the one hello on the stream (replaced by B-123)
  test/             *.test.ts, run by `ng test`
apps/hub/src/domain/gate.ts        the kind `page`
apps/hub/src/adapters/page.ts      reads the folder: bytes, type, ETag, headers, the version in the page
apps/hub/src/adapters/api.ts       one function for each file, registered with its kind
apps/hub/src/compose.ts, hub.ts    hand the page in; the line in the log for a hub without one
apps/hub/src/check.ts              tries the page
apps/mctl/src/commands/hub.ts      `open`; `start` and `stop` remove a file that is left
apps/mctl/src/commands/hub-open.ts the file and the command of each system
scripts/copy-page.mjs              the page into the bundle folder of the hub, or a message
scripts/smoke-page.mjs             the step `smoke-page`
scripts/verify-steps.mjs, smoke-install.mjs, boundary-rules.mjs
```

`proxy.conf.json` is the proxy of B-114, decision 8, for the port of the hub of a checkout.

## Traps

In the order in which they cost time here.

1. **The import of `./no-eval` has to stay first in `main.ts`.** A formatter or a rule that sorts imports moves it,
   and nothing fails but the browser's console. The step `smoke-page` is the net.
2. **A test page that does not come from `127.0.0.1` cannot open the stream** in Chrome. Load the page from the hub.
3. **A style in a component is silently missing** in the built page under the policy, and present under `ng serve`,
   which has no policy. Keep styles in files, and look at the built page.
4. **`ng serve` has none of the headers of the hub.** What the policy refuses shows only in `smoke-page`.
5. **Two versions of zod** double the page and break trap 1. Look at the size of the main file after an update.
6. **The gate checks the function that Hono runs.** Register the files as the routes are registered, with `routeOf`.
   A path that is looked up a second time is a way around the gate (B-114, "What was found while building").
7. **`fetch` of Node does not send a `Host` that a test sets.** Tests of the address go over a raw socket, as
   `gate.test.ts` and `server.int.test.ts` do.
8. **`explorer.exe` does not open an address** from a program. Use the command of decision 7.
9. **`xdg-open` can stay as long as the browser.** Do not wait for its end.
10. **`mctl` may not load zod** (`pnpm smoke` checks the bundle). `open` needs nothing of the contracts: the code and
    the port come from `core`.
11. **The hub has no console on Windows.** `mctl` opens the browser, never the hub.
12. **`--check` runs while another hub uses the state folder.** It reads its own version folder and nothing else.
13. On Windows, `mctl hub start` in a pipeline waits for the end of the hub (`AGENTS.md`). `smoke-page` starts the
    hub the way `smoke.mjs` does.

## Risks / Trade-offs

- **The page is public on this machine.** Another user can load it and read its scripts, which are public anyway. He
  gets no credential, and the page shows him "not signed in". → The same people can read the health today.
- **A browser extension, or a `.html` bound to an editor,** can keep `mctl hub open` from leading to the page. → The
  message always names the file, and the code in it dies after a minute.
- **About 300 packages more** to build and test (ADR-0017 named them). → Install scripts stay off; `pnpm audit` in the
  handoff; none of them is in the hub or in `mctl`.
- **The page of this part is plain** and lives for one part. → Question 3.
- **`open.html` and the history of the browser hold a code that is good for up to a minute,** for the whole minute
  when the browser was signed in already. Both can be read by this user alone. → Decision 7. It is the choice of
  B-114 against a code on a command line.
- **A first part of three sessions is at the upper end of an M.** If it runs over, the cut inside of it is after the
  hub serves the page: `mctl hub open` and the sign-in would be a part of their own.

## Documents

No new ADR. ADR-0017 gets a dated note: *"The page is served by the hub from memory under a content policy that
allows no inline script or style, so styles are files. The router, when it comes, keeps its place after `#`."*
ADR-0015 says already that the hub serves the built dashboard. `docs/ROADMAP.md` §3 marks `apps/dashboard` as there,
and its table of rules stays. `README.md` and `QUICKSTART.md` say how to open the dashboard, and that a `.html` file
should open in a browser.
