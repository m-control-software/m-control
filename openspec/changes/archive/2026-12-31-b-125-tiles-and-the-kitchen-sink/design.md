# Design

## The gist

- The board draws one tile for each session, as the approved pictures have it: large up to 8, compact up to 20.
- **On the Xeneon, 8 sessions are large tiles in every font.** What does not fit gets shorter, never the tile.
- In a small window a board first gets fewer columns, then compact tiles, then it scrolls. Nothing is ever cut.
- While the hub does not answer, every tile is hatched and says "No reading" and what it was last. None is lit.
- The mouse or the keyboard on a tile shows a name in full, when it is cut. Touch shows nothing.
- A tap on a tile does nothing yet, and a tile does not look like a button until it opens something (B-212).
- The lane says how many need you, and who cannot say if it waits.
- `#/kitchen-sink` shows the tiles and the lane in every state. `pnpm look` checks it in the built page, without a hub.
- **A spike ran most of this,** not all: the built page from a demo hub, four scenes, six windows, dark and light, and
  nothing was cut or covered in any of the 48. It is not on the branch. A second model then attacked the proposal with
  that spike in five fonts; what it found is in here.
- The owner answered the nine questions on 2026-12-31: [below](#the-owners-answers).

The pictures of the spike and of the built page were in this folder until the merge. They are in the history of the pull
request, #66. `pnpm ui:shot` takes new ones.

## As built, and what differs from this design

Where the parts below say something else, this one and the answers are right.

- **A board has empty spots,** as the approved [picture of one session](../../../../docs/design/images/strip-one-session.png)
  has them. This design had overlooked it, and one session would have been a tile over the whole height. So the number of
  sessions changes the size of a tile only between 8 and 9.
- `TILE_MIN` is 63 × 44 and 38 × 23, proven in five fonts. Three more texts needed a shorter form: "Answer in the app",
  "Cannot say if it waits", and "No name" or "?" for "Project unknown".
- **The short forms are not an attribute.** A script writes a text into its place, a name without its middle or the first
  form that fits, all of them measured in one layout (`src/tile/fit.ts`).
- With nothing that waits the lane also says "4 working, 1 idle, 1 done", as the approved picture has it.
- `no-eval` is imported by `hub.ts` too: a place that is loaded later moved zod in front of it, and the policy of the hub
  refused what zod does then. Only `smoke-page` could see that.
- `pnpm look` ends with 2 also when the built page is older than its sources.
- **The page has one clock** (`src/now.ts`), which ticks once a second. The lane had read one of the hub, every five
  seconds, and said another time than the tiles while the hub was silent. The time of day reads the same one.
- **The tooltip is placed by its own size and stays in the place of the board.** Where there is no room beside the tile it
  lies over it. Names that are higher than the board scroll in it, by the wheel and the up and down keys.
- **A tile that has the focus and goes gives it to the tile on its spot,** or to the last one, and without a tile to the
  board. The next arrow key goes on from there.
- **The board follows the window in its `resize` event,** and not only by a `ResizeObserver`. Chrome can deliver that one a
  frame or two after the window has changed (seen in a log: window at 844 × 300, the old board, a look at 396 px of height,
  and only then the observer). The page scrolled in that frame, and CI was red for it in one run of eight. The frame of
  the page also cuts off what is higher than the window. `smoke-page` holds the observers back and looks. The event is not
  always in time either: Chrome can draw one frame with the new size and send it 1 to 20 ms later. No script can know it
  then; the old board is cut off for that frame, and no scroll bar comes. So a check waits for the event, not for a frame.
- **The clock is read with every message of the hub.** It could be a second behind, so a session that was 2 min old when
  it came said "1 min" for a moment: in the demo, which renews its times, 75 times in 25 s.
- "Made up, to look at" stays above the stages of the kitchen sink while they scroll.

**What it costs.** The page: 771 kB before and 811 kB now, 189 and 205 kB gzip (JavaScript and CSS). CI, in seconds, the
shortest and the longest of six runs of `main` and of four of this branch, before the repairs after the verdict:

| | `main` | This branch |
|---|---|---|
| All steps, Ubuntu | 274 to 372 | 274 to 385 |
| All steps, Windows "checks" | 137 to 226 | 168 to 226 |
| `look`, Ubuntu and Windows | 5 to 8, 6 to 9 | 9 to 16, 14 to 21 |
| `smoke-page`, Ubuntu and Windows | 48 to 61, 36 to 52 | 61 to 72, 47 to 60 |

The repairs add some 20 s to `smoke-page`. The last runs are in the pull request.

## The owner's answers

On 2026-12-31, after he had seen the pictures of the built page: the advice, in all nine.

| | Question | Decided | Not taken |
|---|---|---|---|
| 1 | A low window with more sessions than fit. In 844 × 300, twenty tiles would leave a name 5 units | The board scrolls, three tiles in a row. A wait can be out of sight; the count in the lane has it | A smaller tile without its title: one row more, for a third kind of tile |
| 2 | What the lane says next to the tiles, until B-209 | The top of the approved lane: "2 need you" and "6 of 8 read clearly", or "Nothing needs you" with who cannot say, or "Can't tell" | Nothing |
| 3 | An inferred status whose words do not fit | "Permission?". Design rule 2: never look surer than it is | "Permission" |
| 4 | Where a compact tile says what it was last, while the hub does not answer | "Was: Permission" in the place of the title, so "No reading" is always in the same place | In the place of "No reading" |
| 5 | The time on a tile that was "No reading" before the hub went silent | **Its own, older time.** A time is never fresher than what it is about, so "read … ago" is the age of the reading too | The time since the hub was heard, as in the approved picture. It was built first |
| 6 | What says "made up", now that tiles take the place of "8 made-up sessions" (B-129) | The lane: "These sessions are made up." | Only the label DEMO and the frame |
| 7 | Where a browser says since when it is signed in and as which device (B-126). Tiles take that place | Here only while the hub has no session. **B-111 brings it into Settings → About** | |
| 8 | Sentences that are in no approved picture: "Not confirmed", "Nothing was read before", "Was: not known", "Project unknown", "No name", "?", "Answer in the app", "Cannot say if it waits", "4 not shown", "1 of them needs you." | As they are | |
| 9 | A ninth session on a board that nobody touches | The tiles become compact at once. The 10 seconds count from the last touch | Always wait for 10 seconds |

## Decided without you, and how

| What | Decision | Why |
|---|---|---|
| A tap on a tile | Does nothing. No change under the mouse or the finger, an ordinary cursor. It takes the keyboard focus | "What looks like a button is one, and nothing else is." B-212 brings the tap |
| A ninth session arrives | For 10 seconds without a touch the board keeps its large tiles, and scrolls. Then it is compact | The README. On the strip, 9 large tiles have no room, so they scroll for that time |
| Project, title or branch that the hub does not know | "Project unknown"; an empty line for the other two, which keeps its room | A tile never changes its height |
| A place that the hub does not know | Left out: "Grok Build" | "Grok Build · Place unknown" was cut in four of five fonts |
| The middle of a name | A script takes it out, as approved: "quillbase-doc…r-service". Below 7 letters only the start stays | Plain CSS left a hole and cut the tail |
| The name or the time, where both do not fit | The time is whole, always | The item |
| "Last seen working" or "Last seen: working" | With the colon, everywhere | The approved picture of the silent hub has both. "Last seen needs permission" is no sentence |
| A last status that was inferred | "Last seen: probably working", short "Was: Working?" | The contract: with `stale`, `verified` is about the last status |
| The limits of the wait bar | 10 and 30 minutes as data in the tokens | The settings are B-111 and B-209 |
| More than 20 sessions | 19 tiles. The last spot says how many are not shown, and how many of them wait | The README. Without the second, a lit board looks complete |
| Where the kitchen sink lives | In the page that everybody installs, loaded only when its address is opened (7.6 kB, 3.2 kB gzip), no link to it. It says "Made up, to look at" on top | A second build for tests would be checked in place of the one that runs |

## Left out, and who has it

| What | Item |
|---|---|
| The list of waits, alerts, takeover, "Got it" | B-209 |
| What a tap opens, "Answer here", moving a tile | B-212 |
| **Groups by project.** The approved `strip-20-sessions` has them; the board shows the order of the hub | B-212 |
| **The spot of an ended session stays empty for a while.** Today a session that goes moves all after it. The demo hides that: only its last one goes | B-212 |
| The kitchen sink for the rest of the page: the notices, "No agents", the sign-in, the settings, the bar, the foot | A new item. B-111 has the settings, whose heading is cut in three fonts |
| The limits as settings, themes, fonts | B-111 |
| Real sessions; how long the hub holds back a reading | B-109 |

## Next to the mockup

What the built page was compared with.

| Scene | Compare with (`docs/design/images/`) | Differs on purpose |
|---|---|---|
| `day` | `strip-two-waiting`, `desktop-two-waiting`, `ultrawide-two-waiting`: the board and the top of the lane | "Claude", not "Claude Code"; "Last seen: working"; no list of waits; nothing below the board; no groups |
| `twenty` | `strip-20-sessions`, `desktop-20-sessions`, `ultrawide-20-sessions` | The same. Its sessions are not those of the picture |
| `every-status` | `strip-every-status` | **The picture has 12 large tiles, which the strip has no layout for. The scene has 20, so they are compact.** Large ones in every status: the kitchen sink |
| `long-names` | Nothing: the mockup has one long name, in `strip-20-sessions` | Nothing |
| A stopped demo | `strip-hub-gone` | "Last seen: working" with a colon on a tile that was not read before; "Was: …" on compact tiles (question 4) |

**What the demo does not have:** 8 sessions in every status as large tiles; a board on which nothing waits and somebody
cannot say; a board that nobody can read; more than 20; a session that goes from the middle; a scene whose times stand
still (`day` changes after 5 s and has 7 tiles after 15, so take its pictures with a stopped clock). The kitchen sink
has the first four.

## For whoever builds it

Decided before, and no choice here: `apps/dashboard/AGENTS.md`, `packages/tokens/AGENTS.md`, `STATUSES`, `DENSITY`, the
README of the design. **The README and the approved pictures decide how a tile looks.**

**"Measured" means: run in the spike,** on Linux, Chrome 159, Angular 22.3.4 zoneless, the built page, Barlow. "The
attack measured" is the second model, with the same spike in five fonts. The spike is in a folder outside of the
repository, with a README: what to take over and what not. The orchestrator has its path. **"Not in the spike"** marks
what nobody has run.

### 1. The plan of the board, in the tokens

`packages/tokens/src/board.ts`: `boardPlan(layout, count, width, height)` with its numbers as data, no browser in it, as
`layoutFor`. Sizes in units. It gives `columns`, `density`, `rowHeight` (null: the rows share the height) and `scrolls`.

| Layout | Up to 8 sessions | 9 to 20 | Rows |
|---|---|---|---|
| strip | 4 columns | 5 | Share the height |
| desktop | 4 | 5 | 46 units large, 26 compact |
| ultrawide | 8 | 10 | The same |

These are the grids of the mockup (`.g8`, `.g20`). Then, **in this order, which is the one the spike has:**

1. Up to 8 sessions: large, with the columns of the table. While a column is narrower than `TILE_MIN.large.width`, one
   column less, down to 2.
2. Large with those columns, if a row is at least `TILE_MIN.large.height` and all rows fit the height. Else compact.
3. Compact starts with the columns of its own row of the table: **4 (8 on the ultrawide) for up to 8 sessions,** 5 (10)
   for more. While a column is narrower than `TILE_MIN.compact.width`, one column less.
4. A row is never lower than `TILE_MIN.compact.height`. When the rows need more than the board has, it scrolls.

Tests for 8 sessions, as the spike plans them: 1920 × 900 (ultrawide) is large in 6 columns, 1720 × 800 in 5, 1100 × 800
in 3; **2560 × 720 is large in 4 columns.** The first text of this design made the first three compact.

- **`TILE_MIN.large.width` is at most 67.** A large tile on the Xeneon is 67.4 wide, and 8 sessions there are large in
  every font. So a text that does not fit gets shorter (2), and this number is never raised over 67 to make one fit.
  `TILE_MIN.large.height` 44, compact 38 × 23: measured in Barlow only, and the attack found 58 wide too narrow for
  large tiles in Barlow already. Find the numbers with the stages of 6.
- **The board measures itself** with a `ResizeObserver`, in units, by its `clientWidth`, so without a scroll bar, and it
  has `scrollbar-gutter: stable` while it scrolls. On Windows the bar takes 15 px (the attack measured tiles of 37.3
  units where 38 were planned). It reads the layout from the nearest `data-layout`.
- **A change of the number waits; a change of the window does not.** Until nobody has touched the board for 10 seconds,
  the density stays as it is, and a board that has no room for it scrolls. Not in the spike.
- Tiles of one project that stand next to each other are closer by `TILE_JOIN`, as the specimen does.

Measured, Barlow, with the demo:

| Window | Unit | `day` (8) | `twenty` | Problems |
|---|---|---|---|---|
| 2560 × 720 | 7.2 px | large, 4 × 2 | compact, 5 × 4, tile 387 × 171 px | 0 |
| 1707 × 480 | 4.8 | large | compact, 258 × 114 | 0 |
| 1920 × 1080 | 4.09 | large, rows of 46 | compact, 313 × 106 | 0 |
| 3440 × 1440 | 4.41 | large, 8 × 1 | compact, 10 × 2 | 0 |
| 844 × 300 | 4 | compact, 3 columns | compact, 3 columns, 168 × 92, scrolls | 0 |
| 640 × 240 | 4 | compact, 2 columns, scrolls | compact, 2 columns, scrolls | 0 |

### 2. What a tile says

One function without Angular, `tileWords(session, now, heard, isOld)`, gives every text and class of a tile. Every
sentence of a tile is in that one file.

| Part | From |
|---|---|
| "Claude · Terminal" | `agent`, `surface`. A place that is not known is left out |
| "read 2 s ago" | `now − readAt`, never below 1 s. Large tiles only |
| Status | `wordsOf(status, { inferred: !verified })`, short: `short` of `STATUSES`, with "?" when inferred (question 3) |
| Last line | Waiting: "Answer in the terminal", "… in VS Code", "… in the desktop app", or "Answer where it runs". Not verified: "Inferred from the log" only when `statusSource` is `log`, else "Not confirmed". `done`: "Finished its turn". `failed`: "Stopped with an error". `ended`: "The process is gone". `unknown`: "It cannot say if it waits". `stale`: "Last seen: working" from `lastStatus`, with "probably" when not verified, or "Nothing was read before". Else "Read from the registry", "… hooks", "… the event log" |
| Time | `durationText(now − statusSince)`. null: none, and the line keeps its height |
| Wait bar | `now − statusSince` against the takeover limit, with the mark at the alert limit |

**Three texts have a short form, and the tile takes it where the long one does not fit.** Measured after a render, as
an attribute on the tile, because the font decides it and no number can:

| Long | Short |
|---|---|
| "Needs permission", "Probably needs permission" | "Permission", "Permission?" |
| "Grok Build · Terminal" next to "read 59 min ago" | "Grok Build" |
| "Last seen: needs permission" next to "9 h 59" | "Was: Permission" |

The spike has the first. **The other two are not in the spike:** the attack found both pairs cut on the real strip in
Atkinson and Iosevka. Every other last line has to fit a tile of 67 units in every font; `pnpm look` says so. One that
does not gets shorter words in `tileWords`, never a cut. "Not confirmed" is a new sentence and in no picture.

- What m-control says in the place of a name ("Was: Permission", "Project unknown") is no text of the user, so no
  `data-user`: `pnpm look` has to check it.
- **A tile that starts to wait pulses three times** (`arrive`), only when it changes while it is shown. Not in the spike.

### 3. While the hub does not answer

Tiles are shown while the state of `Hub` is `live` or `silent`, and words in every other state, also when `Hub` still
holds sessions (a full hub, another version). While `silent`, every tile whose status is not `unknown`:

- looks like `stale`: hatched, the icon and the words of "No reading", no surface, no wait bar, nothing turns;
- last line "Last seen: needs permission", from the status it had; a tile that was `stale` keeps what it said;
- the time: the clock minus `heard()`. A tile that was `stale` keeps its own, older one (answer 5);
- "read 3 min ago": the clock minus `readAt`, as always.

An `unknown` tile stays as it is. Measured: after
`mctl hub stop --demo`, no tile has a surface, in six windows, and nothing is cut.

The lane gets "The board shows what it said last." after the times, only when the page has a session. **B-128 and B-129 change `src/hub/` next to this:** take
`words.ts` as it is then. B-129 put "8 made-up sessions" into `boardWords`; that sentence goes with this item
(answer 6).

### 4. Names and the tooltip

- **`fitName` takes the middle out of project and branch:** the whole name where it fits; else as many letters as fit,
  58 % from the start and the rest from the end, around "…"; with fewer than 7, only the start. It counts letters with
  `Intl.Segmenter`, never half of one. The element says with an attribute that it is cut and has the whole name in
  another one; Angular writes nothing into it. A title loses its end by CSS, and `scrollWidth` says when.
- **A `ResizeObserver` on the names decides when it runs,** with the name, the font and its weight in the key. Not the
  arrival of a session: that changed the page 3164 times a minute in the spike. And not only the board's size: on a
  compact tile the name shares its row with the time, which grows by itself. The spike has a cache and no observer.
- **One tooltip for the board.** For the keyboard: on `focusin` when the tile matches `:focus-visible`, which it does
  not after a tap. For the mouse: on `pointerover` with `pointerType === 'mouse'`. It lists the names of that tile that
  are cut, in full. With none cut it does not appear. Hidden on `pointerout`, `focusout` and Esc. After a scroll it is
  placed anew for a tile that has the focus, and hidden for the mouse. `role="tooltip"`, named by `aria-describedby`.
  Measured in the spike: shown for mouse and focus, absent with nothing cut. **The attack measured that the spike also
  shows it after a tap;** the rules above are the repair, and are not in the spike.
- The tile has `role="group"` and an `aria-label` with the names in full.

### 5. How often a tile is drawn again

Measured with 20 compact tiles for 60 steps of one second, each with a new `readAt` for every session: Angular looked
at 1200 templates and changed the page 64 times. A real `day` with large tiles: the attack counted 274 changes in 20 s,
because "read 2 s ago" changes every second on each. (The 13 of my own run for large tiles were wrong: its readings
were always 0 s old.) Twenty messages one by one took 109 ms.

**The rule:** the board has one clock that ticks once a second, from `Date.now()`. A tile turns its session and the
clock into its texts in one `computed` whose result compares equal while no text changes, and the template reads only
that. A test counts that a new `readAt` which changes no word changes nothing in a compact tile. It sets no limit for
large ones below one change a second for each.

### 6. The kitchen sink, and `pnpm look`

- **`#/kitchen-sink`,** loaded when asked for. On top: "Made up, to look at. None of these sessions is real."
  `smoke-page` looks for that sentence. It is made of stages as the specimen is: an element of a fixed size with
  `data-layout` in it, and the real components inside with sessions and a time of their own.
- **Stages of tonight:** the real boards (the strip is 272.5 × 98 units) and the smallest tile of each kind, each
  with: every status; every agent × every place next to "read 59 min ago"; every last line next to "9 h 59"; every
  `lastStatus`, verified and not; nothing known; long names, also of letters that are two units of UTF-16; 20; 21. All
  of them once more while the hub does not answer. **The lane:** some wait; nothing waits; nothing waits and three
  cannot say; nobody can be read; the hub does not answer, with its last sentence. What is missing: "Left out" above.
- **`pnpm look` gets a second part.** It serves `apps/dashboard/dist/browser` itself: no hub, no port, and every request
  to `/api` is refused. It sets the size of the stages and the font as today, and runs `findProblems` and `findPairs`.
  Measured: 12 rounds in 8 s, so about 20 s more for five fonts.
- **It needs the built page.** `look` moves behind `build` in `scripts/verify-steps.mjs`. Without a build it ends with 2.
- **It cannot pass on nothing:** it ends with 2 unless every status is there as a large and as a compact tile (each
  tile carries its status and density as attributes), and unless it finds the mistakes that it plants into a stage.
- **Every theme:** a theme is colours only, so nothing is cut differently. `findPairs` says which colours meet on the
  real tiles, and `contrast.ts` checks those pairs in every theme.
- **The specimen stays** for what has no component yet. An item that builds a component moves its checks here.
- **`smoke-page`** opens `#/kitchen-sink` from the hub and fails on any report: the policy is not in `pnpm look`.

### 7. The check of "Done when", in `smoke-page`

`checkWindow` drops every "covered" as soon as anything scrolls (`smoke-page-shell.mjs`). With tiles that is the case
exactly in the low windows. So: with `twenty`, in every window, `findProblems` runs on the board alone with nothing
dropped, at the top, in the middle and at the end of its scrolling. 844 × 300, 640 × 480 and 960 × 480 scroll with twenty
sessions and are `roomy` today. Use `twenty` or a stopped clock: `day` changes after 5 s.

### 8. The seams

| File | This change |
|---|---|
| `src/shell/board.ts` | The board in place of `<mc-board-says>`, for `live` and `silent` with a session |
| `src/hub/board-says.ts`, `boardWords` | Lose the sentence about sessions that are not shown, and B-129's "made-up sessions" |
| `src/app.ts` | The count of question 2 in **`lane-top`**, below `<mc-hub-gone>`. Its first line is an `h2` |
| `scripts/smoke-page-demo.mjs` | Waits for tiles, not for a sentence that counts sessions |
| `scripts/smoke-page-shell.mjs` | The windows that scroll with tiles; design 7 |
| `src/shell/shell.ts` | The arrow keys reach a tile |

`lane-top`, because `lane-calm` is below the notices, and the approved `strip-hub-notice` has the count on top. An
`h2`, because a lane without a heading or a button collapses in a window that is higher than wide (`shell.css`).

## Traps

1. `text-box` trims a block, not a flex container. A line that is a flex row is as high as its font says.
2. `findProblems` does not see a name over a name: it skips two texts of the user.
3. Angular's `[class]` on the host throws away a class that a script has set. Use an attribute.
4. A picture that is higher than the window changes the layout. Take a picture of an element.
5. `addStyleTag` is refused by the policy of the hub. A check that needs a rule uses `insertRule`, and loads the page
   again before the next picture.
6. A container query cannot use `var(--u)`. That is why the board decides in a function.
7. A large tile without a time has a lower last line. The spike puts a letter without a width there.
8. Playwright hides the scroll bar that Chrome on Windows shows.

## Risks / Trade-offs

- **A wait that is scrolled away in a low window.** → The count in the lane. B-209 brings the list.
- **Two copies of the tile's CSS,** in the specimen and in the page. → The specimen loses its tile with its last screen.
- **The smallest sizes and two short forms are not proven in five fonts.** → The stages, in `pnpm look`. The builder
  finds the numbers; the rule for what gives way is fixed.
- **`pnpm look` is 20 s longer and needs a build.** → It runs behind the build.

## Documents

`docs/design/README.md`: "Layout per screen" gets the low window and the ninth session; "Names that do not fit" the
rule of 7 letters; "When the hub does not answer" the colon and "Was: …"; "What B-102 changed" the short forms.
`apps/dashboard/AGENTS.md`: the kitchen sink, and where a tile's sentences are. `packages/tokens/AGENTS.md`: what
`pnpm look` checks now. `CHANGELOG.md`. No ADR.
