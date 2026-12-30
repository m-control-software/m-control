# Design

## The gist

- The board draws one tile for each session, exactly as the approved pictures have it: large up to 8, compact up to 20.
- A tile that is too low or too narrow for its lines becomes the compact one. When that has no room either, the board
  gets fewer columns and scrolls, and a status takes its short word ("Permission"). So nothing is ever cut.
- While the hub does not answer, every tile is hatched and says "No reading" and what it was last. None is lit.
- The mouse or the keyboard on a tile shows a name in full, when it is cut. Touch shows nothing.
- A tap on a tile does nothing yet, and a tile does not look like a button until it opens something (B-212).
- `#/kitchen-sink` shows every tile in every state. `pnpm look` checks that place in the built page, without a hub.
- **A spike ran all of this:** the built page from a demo hub, four scenes, six windows, dark and light. The check of
  `pnpm look` found nothing cut or covered in any of the 48. It is not on the branch.
- Four questions are yours. None changes most of the code: three are a line, one is a component that is built last.
- Measured in Barlow only. The other fonts are the job of `pnpm look` once the code is there.

Every picture is in [pictures/](pictures/) and goes before the merge. **All of them are the output of real code:** the
spike, built and served by a demo hub or opened as `pnpm look` will open it. Three are that output with something
changed afterwards, and say so.

**All 60 were taken again after the repairs of 23:15** (the count in ink on light, names without a hole and without a
cut tail, one line for every status, one form of "Last seen: …"). Looked at again afterwards, one by one:
`q2-b-lane-count-dark` and `-light`, `q4-a-last-seen`, `long-names-strip-dark`, `twenty-low-dark`,
`every-status-large-strip-dark`, `hub-gone-day-strip-dark`, `smallest-compact-dark` and `kitchen-sink-spike`. The others
were checked after the repair by the measurement only: nothing cut or covered in any of them. Before the repair I had
looked at about twenty more, of every kind.

## Questions for the owner

### 1. A low window with more sessions than fit

In a window of 844 × 300, twenty compact tiles do not fit: each would be 26 units wide, and a name would get 5.

- **A: the board scrolls.** Three tiles in a row, each as on the Xeneon, and the rest below. ![A](pictures/q1-a-scroll.png)
  Leads to: a wait can be out of sight. The count in the lane (question 2) still has it.
- **B: a smaller tile without its title,** so four rows fit instead of three. It still scrolls with twenty.
  ![B](pictures/q1-b-two-lines.png) (Real code, with the title hidden afterwards.) Leads to: a third kind of tile,
  with sizes that nobody has approved.
- **C: no scrolling, all twenty squeezed.** Names and statuses are cut. It breaks "Done when", so it is no real option.

**Advice: A.** A low window is a rare case, and B buys one row for a new kind of tile. Another answer changes **a
line** for C, and **one component** for B.

### 2. What the lane says, now that there are tiles

The list of waits, the alerts and the order belong to B-209. Until then the lane next to a lit board is empty.

- **A: nothing.** ![A](pictures/q2-a-lane-empty-dark.png) (Real code, with the count painted over.) Leads to: "how many
  need me" has no answer from the chair, until B-209.
- **B: the count, as in the design:** "2 need you" and "6 of 8 read clearly", or "Nothing needs you" with the same second
  line. No list, no bars. ![B, dark](pictures/q2-b-lane-count-dark.png) ![B, light](pictures/q2-b-lane-count-light.png)
  Leads to: B-209 replaces this component with the real lane.
- **C: the count and the list of waits with their bars.** That is half of B-209 in this item.

**Advice: B.** It is the first thing the design promises, and it is thirty lines. Another answer changes **one
component**. It is built last, and left out with A.

### 3. A status that was only inferred, where its words do not fit

"Probably needs permission" does not fit on the Xeneon: measured in Barlow, it needs 58 units, a large tile has 52 and a
compact one 40. On the desktop and the ultrawide it fits on both. The mockup shows only "Probably working", which fits
everywhere. The picture is a compact tile; a large one gets the same word.

![A, B and C](pictures/q3-a-b-c-inferred.png)

- **A: "Permission?"** The short word with a question mark. Leads to: the doubt stays visible.
- **B: "Permission".** Leads to: an inferred status looks like a read one.
- **C: the long words, cut.** Breaks the rule that the words of m-control are never cut.

**Advice: A.** Design rule 2: never look surer than it is. Another answer changes **a line**. A status that was read,
not inferred, keeps its full words wherever they fit, as approved.

### 4. A compact tile while the hub does not answer

The large tile says "Last seen: needs permission" in its last line. The approved compact tile has no such line.

- **A: its second line says what it was last,** in place of the title, while the hub is silent: "Was: Permission". The
  short form, because "Last seen: needs permission" is cut on a narrow tile. ![A](pictures/q4-a-last-seen.png)
- **B: the title stays,** and a compact tile says only "No reading". ![B](pictures/q4-b-title-stays.png) (Real code,
  with the text put back afterwards.)

**Advice: A.** When the hub goes dark, "which ones were waiting for me?" is the question, and with B twenty tiles look
the same. Another answer changes **a line**.

## Decided without you, and how

| What | Decision | Why |
|---|---|---|
| A tap on a tile | Does nothing. The tile shows no change under the mouse or the finger and has an ordinary cursor. It takes the keyboard focus, for the tooltip and the arrow keys | "What looks like a button is one, and nothing else is." B-212 brings the tap |
| When a tile is compact | By the number first (9 and more). Then by its room: a row lower or a column narrower than a large tile needs | The item and the README say so. Both, because 8 sessions in a low window must be compact too |
| The time on a tile that was "No reading" before the hub went silent | Its own, older time. The approved picture shows the hub's time on every tile | A time on the page is never fresher than what it is about |
| Project, title or branch that the hub does not know | "Project unknown"; an empty line for the other two, which keeps its room | The contract has null for all three. A tile never changes its height |
| The middle of a name | A script takes it out, as in the approved picture: "quillbase-doc…r-service". Where fewer than 7 letters fit, only the start stays: "Projec…" | A tail of a fixed length in plain CSS was tried first: it left a hole after "…" and was itself cut on a narrow tile |
| The name or the time, where both do not fit | The time is whole, always. The name gets what is left: "larksp…api" at 844 × 300 | The item: a time is never cut. The tooltip and, later, the details have the name |
| "Last seen working" or "Last seen: working" | With the colon, everywhere. The README has the first for a session that cannot be read, and the approved picture of the silent hub has both | One form on one screen. "Last seen needs permission" is no sentence |
| The colour of the count | `--c-count`: the colour for "needs you" on dark, ink on light | The tokens and the approved pictures |
| The limits of the wait bar | 10 and 30 minutes as data in the tokens | The settings for them are B-111 and B-209 |
| "Answer here", "2 requests are open" | Not there | No session is managed yet, and the contract has no requests |
| More than 20 sessions | 19 tiles, and the last spot says how many are not shown | The README says so |
| Where the kitchen sink lives | In the page that everybody installs, loaded only when its address is opened (2.5 kB), with no link to it | A second build for tests would be checked in place of the one that runs |

## Next to the mockup

What the pictures of the built page have to be compared with in the morning. The demo fills them.

| Scene | Compare with (`docs/design/images/`) | Differs on purpose |
|---|---|---|
| `day` | `strip-two-waiting`, `desktop-two-waiting`, `ultrawide-two-waiting`: the board only | "Claude", not "Claude Code"; "Last seen working"; no open session below the board; the lane (question 2) |
| `twenty` | `strip-20-sessions`, `desktop-20-sessions`, `ultrawide-20-sessions` | The same. Its sessions are not those of the picture |
| `every-status` | `strip-every-status` | **The picture has 12 large tiles, which the strip has no layout for. The scene has 20, so they are compact.** For large ones in every status: the kitchen sink |
| `long-names` | Nothing: the mockup has one long name, in `strip-20-sessions` | Nothing |
| A stopped demo | `strip-hub-gone` | The time of a tile that was "No reading" before; "Last seen: working" with a colon on that tile too; "Was: …" on compact tiles (question 4) |

**What the demo does not have:** a scene with exactly 8 sessions in every status as large tiles (the sink has them); a
session that is managed; one with two open requests; more than 20; a scene whose times stand still, so two pictures of
`day` differ in their minutes; and no command stops the readings without stopping the hub. None is needed for this item.

**The smallest tiles:** [compact](pictures/smallest-compact-dark.png), [large](pictures/smallest-large-dark.png),
[compact, hub gone](pictures/smallest-compact-hub-gone-dark.png). **Low window:** [twenty](pictures/twenty-low-dark.png), [day](pictures/day-low-light.png),
[640 × 240](pictures/twenty-640x240-dark.png). **Strip:** [day](pictures/day-strip-dark.png),
[twenty](pictures/twenty-strip-dark.png), [long names](pictures/long-names-strip-dark.png). **Desktop and ultrawide:**
[day](pictures/day-desktop-dark.png), [twenty](pictures/twenty-ultrawide-dark.png). On both, the lower part is empty until a
session can be opened there. **Every status:** [large](pictures/every-status-large-strip-dark.png),
[the rest](pictures/every-status-large-strip-rest-dark.png), [compact](pictures/every-status-compact-strip-dark.png),
[light](pictures/every-status-large-strip-light.png). **Hub gone:** [large](pictures/hub-gone-day-strip-dark.png),
[light](pictures/hub-gone-day-strip-light.png), [twenty](pictures/hub-gone-twenty-strip-dark.png),
[low](pictures/hub-gone-day-low-dark.png). **Tooltip:** [mouse](pictures/tooltip-mouse-strip.png),
[focus](pictures/tooltip-focus-desktop.png), [none when nothing is cut](pictures/tooltip-none-when-not-cut.png).
**Kitchen sink of the spike:** [one picture](pictures/kitchen-sink-spike.png), in a window that is higher than wide, so in the layout of the desktop. Its boxes have a fixed height and cut a third row: the real one is made of stages (6). Each scene is there as
`<scene>-<strip|desktop|ultrawide|low>-<dark|light>.png`.

## For whoever builds it

Decided before, and no choice here: `apps/dashboard/AGENTS.md` (styles are files, only `Hub` touches the stream, a time
is the clock minus a time), `packages/tokens/AGENTS.md`, `STATUSES`, `DENSITY`, the README of the design.

**"Measured" means: run in the spike,** on Linux, Chrome 159, Angular 22.3.4 zoneless, the built page. The spike is in
a folder outside of the repository, with a README: what to take over and what not. The orchestrator has its path.

### 1. The plan of the board, in the tokens

`packages/tokens/src/board.ts`: `boardPlan(layout, count, width, height)` with its numbers as data, no browser in it, as
`layoutFor`. Sizes in units. It gives `columns`, `density`, `rowHeight` (null: the rows share the height) and `scrolls`.

| Layout | Up to 8 | 9 to 20 | Rows |
|---|---|---|---|
| strip | 4 columns | 5 | Share the height |
| desktop | 4 | 5 | 46 units large, 26 compact |
| ultrawide | 8 | 10 | The same |

These are the grids of the mockup (`.g8`, `.g20`). Then, in this order:

1. Large, and a row would be lower than `TILE_MIN.large.height` or a column narrower than `TILE_MIN.large.width`: compact.
2. Compact, and a column would be narrower than `TILE_MIN.compact.width`: one column less, until it fits.
3. A row is never lower than `TILE_MIN.compact.height`. When the rows need more than the board has, it scrolls.

`TILE_MIN`: large 58 × 44, compact 38 × 23. The kitchen sink shows a board whose tiles have exactly the smallest size,
in every status, so `pnpm look` proves the numbers in every font. **That stage found the first guess wrong** (44 and 34
wide): "Grok Build · VS Code" next to "read 59 min ago" was cut by 12.9 units, and "Permission?" by 2.4. Measured
with the numbers above, in Barlow: nothing cut or covered. Raise a number that fails in another font; never let a text
be cut.

Measured, Barlow, with the demo:

| Window | Unit | `day` (8) | `twenty` | Problems found |
|---|---|---|---|---|
| 2560 × 720 | 7.2 px | large, 4 × 2 | compact, 5 × 4, tile 387 × 171 px | 0 |
| 1707 × 480 | 4.8 | large | compact, 258 × 114 | 0 |
| 1920 × 1080 | 4.09 | large, rows of 46 | compact, 313 × 106 | 0 |
| 3440 × 1440 | 4.41 | large, 8 × 1 | compact, 10 × 2 | 0 |
| 844 × 300 | 4 | compact, 3 columns, 168 × 95 | compact, 3 columns, 168 × 92, scrolls, 6 short words | 0 |
| 640 × 240 | 4 | compact, 2 columns, scrolls | compact, 2 columns, 186 × 92, scrolls | 0 |

- **The board measures itself** with a `ResizeObserver`, in units (its size divided by the size of one unit), and reads
  the layout from the nearest `data-layout`. So it also works inside a stage of the kitchen sink.
- **A change of the number waits; a change of the window does not.** The density by the number of sessions changes only
  when nobody has touched the board for 10 seconds (README). Not in the spike.
- Tiles of one project that stand next to each other are closer by `TILE_JOIN`, as the specimen does.
- The order is the one of the hub. Groups by project are B-212.

### 2. What a tile says

One function without Angular, `tileWords(session, now, heard, isOld)`, gives every text and class of a tile. Every
sentence of a tile is in that one file.

| Part | From |
|---|---|
| "Claude · Terminal" | `agent`, `surface`. Not known: "Place unknown" |
| "read 2 s ago" | `readText(now − readAt)`. Large tiles only |
| Status | `wordsOf(status, { inferred: !verified })`, and `short` of `STATUSES` where the words do not fit (question 3) |
| Last line | Waiting: "Answer in the terminal", "… in VS Code", "… in the desktop app", or "Answer where it runs". Inferred: "Inferred from the log". `done`: "Finished its turn". `failed`: "Stopped with an error". `ended`: "The process is gone". `unknown`: "It cannot say if it waits". `stale`: "Last seen: working" from `lastStatus`, or "Nothing was read before". Else "Read from the registry", "… hooks", "… the event log" |
| Time | `durationText(now − statusSince)`. null: none |
| Wait bar | `now − statusSince` against the takeover limit, with the mark at the alert limit |

- **Short words are measured.** After a render the board asks each tile whether its status is wider than its room, and
  sets an attribute. The width depends on the font, so no number can decide it. Measured: 0 short words on the three
  screens, 5 or 6 in 844 × 300.
- **A tile that starts to wait pulses three times** (`arrive` of the tokens), only when it changes while it is shown. Not
  in the spike.

### 3. While the hub does not answer

`Hub.isOld()` and `Hub.heard()`. Every tile whose status is not `unknown`:

- looks like `stale`: hatched, the icon and the words of "No reading", no surface, no wait bar, nothing turns;
- last line "Last seen: needs permission", from the status it had, in small letters after the colon. A tile that was
  `stale` already keeps what it said. A compact tile: question 4;
- "read 3 min ago" and the time: the clock minus `heard()`, and never fresher than its own `readAt`.

An `unknown` tile keeps its look and its words, and gets the time of the hub in "read … ago". Measured: after
`mctl hub stop --demo`, no tile has a surface, in six windows, and nothing is cut.

`goneWords` gets the sentence "The board shows what it said last.", after the times, only when the page has a session.
**B-128 changes `src/hub/` next to this:** take its `words.ts` as it is then.

### 4. Names and the tooltip

- **Project and branch lose their middle by a script,** `fitName`: the whole name where it fits; else as many letters
  as fit, 58 % from the start and the rest from the end, around "…"; with fewer than 7, only the start. The element says
  so itself with an attribute, as the README expects, and has the whole name in another one. A title loses its end by
  CSS, and `scrollWidth` says when.
- **It runs only when the name, its room or the font is another one,** and never for a new reading. Without that rule
  the spike changed the page 3164 times a minute in place of 65. Angular must not write into that element: the name
  comes as an attribute.
- On a compact tile the name and the time are one row, so a short time leaves more for the name.
- **One tooltip for the board,** shown on `mouseover` and `focusin` of a tile, hidden on `mouseout`, `focusout`, Esc and
  scrolling. It lists the names of that tile that are cut, in full, on as many lines as they need. With none cut it
  does not appear. `role="tooltip"`, and the tile names it with `aria-describedby`. Never after a touch
  (`pointerType`), and not for a mouse-over that a touch makes.
- It is above the tile in the lower part of the board and below it otherwise, and never outside of the board. Measured:
  shown for the mouse and for the focus, absent on a tile with nothing cut.
- A screen reader gets the names in full from the `aria-label` of the tile.

### 5. How often a tile is drawn again

Measured with 20 compact tiles for 60 steps of one second, each step with a new `readAt` for every session: Angular
looked at 1200 templates and changed the page 65 times. With 8 large tiles: 480 and 13. One step took less than a frame.

**The rule:** the board has one clock that ticks once a second, from `Date.now()`. A tile turns its session and the
clock into its texts in one `computed` whose result compares equal while no text changes, and the template reads only
that. So a new `readAt` that changes no word changes nothing on the page. "read 2 s ago" changes once a second on a
large tile, which is 8 short texts. How long the hub may hold back a `readAt` is B-109.

### 6. The kitchen sink, and `pnpm look`

- **`#/kitchen-sink`,** loaded when asked for (`loadComponent`). It is made of stages as the specimen is: an element of a
  fixed size with `data-layout` in it, and the real board inside with sessions and a time of its own. So one page has
  the strip, the desktop and the ultrawide at once, in any window. Stages: every status large; every status compact;
  inferred; nothing known; long names; 20; 21; the smallest tile of each kind; all of them once more while the hub does
  not answer. A new component adds its stages here, in the item that builds it.
- **`pnpm look` gets a second part.** It serves `apps/dashboard/dist/browser` itself, as it serves the specimen today:
  no hub, no port, and every request to `/api` is refused. It sets the size of the stages and the font as today, and
  runs `findProblems` and `findPairs` on them. Measured: 12 rounds in 8 s, so about 20 s more for five fonts.
- **It needs the built page.** `look` moves behind `build` in `scripts/verify-steps.mjs`. Without a build it ends with 2
  and says "Run pnpm build first".
- **It cannot pass on nothing:** it ends with 2 unless every status is there as a large and as a compact tile (each
  tile carries its status and density as attributes), and unless it finds the mistakes that it plants into a stage of
  that page, as it does in the specimen.
- **Every theme:** nothing is cut differently in another theme, because a theme is colours only. `findPairs` says which
  colours meet on the real tiles, and `contrast.ts` checks those pairs in every theme. A pair that is new fails here.
- **The specimen stays** for what has no component yet: the lane, alerts, the takeover, the settings, the chat. Its
  screens still draw tiles as their background. An item that builds a component moves its checks to the kitchen sink.
- **The policy of the hub** is not in `pnpm look`. `smoke-page` opens `#/kitchen-sink` from the hub once and fails on any
  report. Measured: a style that a script adds is refused there.

### 7. The seams

| File | This change |
|---|---|
| `src/shell/board.ts` | The board in place of `<mc-board-says>`, when the hub has a session, also while it is silent |
| `src/hub/board-says.ts`, `boardWords` | Lose "N sessions, not shown yet" |
| `src/app.ts` | The count of question 2, in `lane-calm` |
| `scripts/smoke-page-demo.mjs` | Waits for tiles, not for "20 sessions, not shown yet" |
| `scripts/smoke-page-shell.mjs` | 844 × 300 is no longer `roomy` once the board has tiles |
| `src/shell/shell.ts` | The arrow keys reach a tile |

## Traps

1. `text-box` trims a block, not a flex container. A line that is a flex row is as high as its font says, and lies over
   the next one. `findProblems` does not see a name over a name: it skips two texts of the user.
6. What m-control says in the place of a name ("Was: Permission", "Project unknown") is no text of the user: without
   `data-user`, so that `pnpm look` checks it.
7. A large tile without a time has a lower last line, and its status stands lower than the one of its neighbours. The
   spike puts a letter without a width there.
2. Angular's `[class]` on the host throws away a class that a script has set. Use an attribute for the short words.
3. A picture that is higher than the window changes the layout to the desktop. Take a picture of an element.
4. `addStyleTag` is refused by the policy of the hub. A check that needs a rule uses `insertRule`.
5. A container query cannot use `var(--u)`. That is why the board decides in a function.

## Risks / Trade-offs

- **A wait that is scrolled away in a low window.** → The count in the lane (question 2). B-209 brings the list.
- **Two copies of the tile's CSS,** in the specimen and in the page. → The specimen is a test page; it loses its tile
  when the last screen with a board is real.
- **The smallest sizes are from one font.** → The stages of the smallest tile, in `pnpm look`.
- **`pnpm look` is 20 s longer and needs a build.** → It runs behind the build, which `verify` does anyway.

## Documents

`docs/design/README.md`: "Layout per screen" gets the rule of the low window; "Names that do not fit" loses the
sentence about a script; "When the hub does not answer" the time of a tile and question 4; "What B-102 changed" the
short words. `apps/dashboard/AGENTS.md`: the kitchen sink, and where a tile's sentences are. `packages/tokens/AGENTS.md`:
what `pnpm look` checks now. `CHANGELOG.md`. No ADR.
