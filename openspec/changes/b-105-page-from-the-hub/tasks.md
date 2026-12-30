# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task, and its traps.
Nothing of the brand kit is committed before the owner has answered question 2 of `proposal.md`: until then the page
shows the name as text, and group 6 waits.

## 1. The workspace

- [ ] 1.1 `apps/dashboard` with Angular 22.3, no zones, one empty component, global styles with the tokens by
  `@import`, `data-layout="desktop"`. The four `allowBuilds` entries, set to `false`, with their reason
- [ ] 1.2 `pnpm build` builds the tokens and the page before `mctl` and the hub; `packages/tokens/AGENTS.md` says so
- [ ] 1.3 The scripts `lint`, `format` and `typecheck` of the app; `test/eslint-config.int.test.ts` and
  `test/format-script.int.test.ts` pass with its config files and its `.html`
- [ ] 1.4 `ng test` with one component test; the root project `unit` leaves `apps/dashboard/test/**` out,
  `test/test-projects.int.test.ts` knows the folder, and `pnpm test:unit` runs both
- [ ] 1.5 `scripts/boundary-rules.mjs`: a config file at the top of a workspace is development code. A test in
  `test/boundaries.int.test.ts` for it, and one that a development package in `src/` is still refused
- [ ] 1.6 `test/package-manager.int.test.ts` with the lockfile of Angular; the root `tsconfig.json` leaves the app out
- [ ] 1.7 `apps/dashboard/AGENTS.md` with `CLAUDE.md`: styles are files, no inline anything, `./no-eval` first, one
  copy of zod, where tests run. `test/docs.int.test.ts` passes

## 2. The hub serves the page

- [ ] 2.1 `gate.test.ts`: the kind `page` passes with a foreign `Sec-Fetch-Site` and a foreign `Origin`, and is refused
  for a wrong address; `public` is as before
- [ ] 2.2 `apps/hub/src/adapters/page.ts`: a folder with folders below it becomes paths with bytes, type, a mark of
  the content and the headers of decision 4; `/` is the page and `/index.html` is nothing. Tests with a folder of the
  test
- [ ] 2.3 `api.ts` registers one function for each file, with its kind; tests over `api.fetch` for every scenario of
  `hub-api`, and over a raw socket for a second `Host` on `/`
- [ ] 2.4 The content policy and `X-Frame-Options` on `/`; a test compares the header with the text of decision 5
- [ ] 2.5 The version in the page: the hub replaces the text of decision 9 before it computes the mark
- [ ] 2.6 A hub without a page: starts, one line in the log, 503 with what to do on `/`; the health and the stream work
- [ ] 2.7 The hub reads the page once: a test deletes the folder of a running trial hub and asks again
- [ ] 2.8 `scripts/copy-page.mjs` in the `build` of the hub; without a built page it fails and says `pnpm build`
- [ ] 2.9 `check.ts` tries the page: missing, a named file missing, `/` not answered as it should be. The trial hub of
  the tests gets a page folder of its own
- [ ] 2.10 `scripts/smoke-install.mjs`: the installed hub answers `/` and every file that the page names, also after a
  rollback and a second switch

## 3. `mctl hub open`

- [ ] 3.1 `test/hub-commands.int.test.ts`: `open --no-browser` prints one path; the file has mode 600 on Linux, leads
  to the port of the running hub, and its code signs a client in once
- [ ] 3.2 No hub, a hub that stops, a program in its place, a hub that does not know the question: the texts of
  decision 7, exit code 1, no file. `test/hub-trust.int.test.ts` for the program in its place
- [ ] 3.3 `--at`: an address of this machine is taken, any other is refused before the hub is asked
- [ ] 3.4 The command of each system as a function with a test: the full path of `rundll32.exe` and `windowsHide` on
  Windows, `xdg-open` on its own on Linux. On Linux, an `xdg-open` of the test first in `PATH` gets the path and no
  code; one that is missing gives the message with the path and exit code 1
- [ ] 3.5 One file at most: a second `open` writes over it, `start` and `stop` remove one that is left
- [ ] 3.6 The usage of `mctl hub`, and an option that `open` does not have

## 4. The page

- [ ] 4.1 `src/hub/code.ts`: the code is read and the address is clean before anything else runs; an address without a
  code, and one with something else after `#`
- [ ] 4.2 `src/hub/credential.ts`: one key; a storage that throws, as a browser with storage turned off does, leads to
  "not signed in" and no error
- [ ] 4.3 `src/hub/who-am-i.ts`: `start`, a close with 4401, any other close, nothing for five seconds; the stream is
  closed in every case
- [ ] 4.4 `src/hub/sign-in.ts`: the answer is read with `SignedIn`; 401, another error, no answer
- [ ] 4.5 The order of decision 8, as a table of cases: signed in with a code does not trade; every row of "keeps"
- [ ] 4.6 The component: one sentence for each state, the version from the tag, "dev server" when nobody replaced it
- [ ] 4.7 `proxy.conf.json` and a `serve` target; `apps/dashboard/AGENTS.md` says how to sign the dev page in

## 5. In a real browser

- [ ] 5.1 `scripts/smoke-page.mjs` and the step `smoke-page` after `build`, with Chrome as its need:
  the steps of decision 11. It fails when the browser reports anything. While group 6 waits, a missing
  `/favicon.ico` is the one thing it lets pass
- [ ] 5.2 `test/verify.test.ts` and `test/agent-config.test.ts` know the step; `CONTRIBUTING.md`, "CI pipeline"
- [ ] 5.3 The seconds of the new and the longer steps on both runners, in the commit message and in the handoff

## 6. The logo (after question 2)

- [ ] 6.1 The four files of decision 10 in `apps/dashboard/public/`, and what the owner chose in question 2: with b,
  the sentence in `README.md` and the short text next to the images. `LICENSE` is not changed
- [ ] 6.2 The logo of the ground that the system asks for; the icon of the tab is answered, so the page loads without
  a 401

## 7. Documents

- [ ] 7.1 `README.md` and `QUICKSTART.md`: `mctl hub open`, and what to do when no browser opens
- [ ] 7.2 `AGENTS.md` (the table of folders, the commands), the guides of `apps/hub` and `apps/mctl`, `docs/ROADMAP.md`
  §3, the note in ADR-0017, `docs/design/README.md` ("Where settings are stored" names B-105), `CHANGELOG.md`
- [ ] 7.3 Sync the specs and archive this change on the branch. The purpose of `hub-api` then names the page next to
  the health, the sign-in and the stream
