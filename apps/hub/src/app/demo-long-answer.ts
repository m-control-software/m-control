/**
 * The long answer of the demo: what an agent says at the end of a large piece of work. It is made up, as
 * everything in a demo, and as long as a real one can get. It has every form that the page knows.
 */

/** A backtick would end the text, so it has another sign for it. */
const written = (text: TemplateStringsArray) =>
  String.raw(text).trim().replaceAll('¬', '`');

export const LONG_ANSWER = written`
The tables fit now. All 214 fixtures render without a column outside of the page, and the 31 that were wrong before are right. The cause was not where the ticket looked for it, so this is a longer answer than you asked for. If you only have a minute, read **What was wrong** and **What I need from you**.

## What was wrong

A table that is wider than the page lost its last column as soon as its header row repeated on the next page. That sounds like a bug in the repeated header. It is not. The header was the only place where the real fault became visible.

The renderer decides the widths of the columns twice:

1. ¬measureTable()¬ goes through every cell once and asks for the smallest and the largest width that the cell can have.
2. ¬breakTable()¬ cuts the table into pages, and for each page it calls ¬fitColumns()¬ again, with the rows of *that page* only.

Most of the time both give the same widths, because the widest cell is in the header. When the widest cell is in the body, they do not:

- On page 1 the long cell is there, so its column gets wide and the others shrink.
- On page 2 the long cell is missing, so the columns get their natural widths back.
- The header is laid out once and **reused** on every page. It keeps the widths of page 1, the body has those of page 2, and the sum of both was used for the clip box.

The clip box was then too narrow by exactly the difference, and the last column fell outside of it. Nothing was lost in the document tree. It was drawn, and then it was cut away.

> The comment above ¬fitColumns()¬ says "cheap, call it as often as you like". It is cheap. It is just not the same answer each time.

### How I know

I made the smallest table that shows it: three columns, two pages, one long word in the second row.

¬¬¬ts
const table = tableOf({
  columns: ['Part', 'Supplier', 'Price'],
  header: { repeat: true },
  rows: [
    ['Bolt M6', 'Hinterland', '0.12'],
    ['Bracket', 'Donaudampfschifffahrtsgesellschaftskapitaen', '4.80'],
    ...fill(60, ['Washer', 'Hinterland', '0.02']),
  ],
});
¬¬¬

Then I printed what the two passes say, in points:

| Page | Column | Width in the header | Width in the body | Difference |
|------|--------|--------------------:|------------------:|-----------:|
| 1 | Part | 74.0 | 74.0 | 0.0 |
| 1 | Supplier | 301.5 | 301.5 | 0.0 |
| 1 | Price | 76.5 | 76.5 | 0.0 |
| 2 | Part | 74.0 | 150.6 | 76.6 |
| 2 | Supplier | 301.5 | 150.7 | -150.8 |
| 2 | Price | 76.5 | 150.7 | 74.2 |

On page 2 the header ends where it should, but the third column of the body begins at 301.3 and the clip box of that cell was taken from the header, at 375.5. So the price was there, 74 points too far to the left of its own window. With a right-aligned number that is the whole number.

### Why nobody saw it for so long

The fixtures had wide tables and they had repeated headers. Not one of them had both, with the widest cell outside of the header. The one customer document in the ticket has a part list in German, and German has the words for it.

## What I changed

The widths are now decided **once for the whole table**, before it is cut into pages. Every page gets the same object, and nobody can ask again. I kept the change as small as I could, but it touches six files because the widths were handed around as four loose numbers.

### ¬src/layout/measure.ts¬

¬measureTable()¬ returns a ¬ColumnPlan¬ now. It is frozen, so a later pass that tries to correct a width fails in the tests and does not do it quietly.

¬¬¬ts
export interface ColumnPlan {
  /** In points, from the left edge of the table. One more than there are columns. */
  readonly edges: readonly number[];
  /** How the widths came about. For the debug overlay and for the tests. */
  readonly because: 'natural' | 'shrunk' | 'forced';
}

export function planColumns(table: TableNode, available: number): ColumnPlan {
  const wanted = table.columns.map((column) => widestOf(column.cells));
  const least = table.columns.map((column) => narrowestOf(column.cells));
  const natural = sum(wanted);
  if (natural <= available) return planOf(wanted, 'natural');
  if (sum(least) > available) return planOf(squeeze(least, available), 'forced');
  return planOf(shrink(wanted, least, available), 'shrunk');
}
¬¬¬

The three words are worth a look, because they are three different promises:

- **natural**: nothing was cut and nothing was broken. Each column is as wide as its widest line.
- **shrunk**: some lines break at a space. No word is broken.
- **forced**: the longest words alone are wider than the page. Words *are* broken, and the document gets a warning in its report.

### ¬src/layout/shrink.ts¬

The old code took the same share from each column. So a column with the number of a page got narrower too, and "1", "0" and "4" stood below each other. The new one takes from the widest columns first, until they are as wide as the next one, and then from both:

¬¬¬ts
export function shrink(
  wanted: readonly number[],
  least: readonly number[],
  available: number
): number[] {
  const widths = [...wanted];
  let over = sum(widths) - available;
  while (over > EPSILON) {
    const open = indexesWhere(widths, (width, i) => width > least[i] + EPSILON);
    const widest = Math.max(...open.map((i) => widths[i]));
    const group = open.filter((i) => widths[i] > widest - EPSILON);
    const next = Math.max(
      ...open.filter((i) => !group.includes(i)).map((i) => widths[i]),
      ...group.map((i) => least[i])
    );
    const step = Math.min(over / group.length, widest - next);
    for (const i of group) widths[i] -= step;
    over -= step * group.length;
  }
  return widths;
}
¬¬¬

It always ends: each round either reaches ¬available¬, or brings one column to its least width, or joins one more column to the group. With ¬n¬ columns that is at most ¬2n¬ rounds. The widest table in the fixtures has 41 columns and takes 19.

### ¬src/layout/break-table.ts¬

This is the file where the second call was. It is gone:

¬¬¬diff
 export function breakTable(table: TableNode, page: PageBox): TableFragment[] {
-  const fragments: TableFragment[] = [];
-  let rest = table.rows;
-  while (rest.length > 0) {
-    const widths = fitColumns(rest, page.contentWidth);
-    const [here, next] = takeRows(rest, widths, page.contentHeight - headerHeight);
-    fragments.push({ header: table.header, rows: here, widths });
-    rest = next;
-  }
+  const plan = planColumns(table, page.contentWidth);
+  const header = layoutRows(table.header.rows, plan);
+  const fragments = pagesOf(table.rows, plan, page.contentHeight - header.height)
+    .map((rows) => ({ header, rows, plan }));
   return fragments;
 }
¬¬¬

There was one more surprise in here. ¬headerHeight¬ was measured with the natural widths. When a header had to break into two lines, it was 12 points taller than the code thought, and the last row of each page overlapped the footer. You have an old ticket about that, *Footer runs into the table*, and I think it is the same thing. I did not close it, because I have only seen it in two fixtures and not in the document that is attached there.

### ¬src/paint/table-painter.ts¬

The clip box of a cell comes from the same ¬edges¬ as the cell itself. Before, it was the sum of two lists that were allowed to be different. This is the line that made the bug visible, and after the change above it would have been right by accident. I changed it anyway, so that it is right on purpose:

¬¬¬ts
const clip = {
  x: origin.x + plan.edges[column],
  y: origin.y + row.top,
  width: plan.edges[column + cell.span] - plan.edges[column],
  height: row.height,
};
¬¬¬

### ¬src/model/table.ts¬ and ¬src/index.ts¬

Only types. ¬TableFragment.widths¬ is gone and ¬TableFragment.plan¬ is there. Nothing outside of this package used it: I looked through ¬quillbase-editor¬ and the two services that depend on the renderer.

## The rules for a table that does not fit

I had to decide some things that nobody had written down. They are in ¬docs/tables.md¬ now. Please read them as proposals:

1. **A table never goes outside of the content box.** Not even by a hair line. The border of the table counts as a part of it.
2. **Spaces are used before words are broken.**
   - A hyphen that the author typed counts as a place to break.
   - A slash does too, but only with at least three letters on both sides. So ¬and/or¬ stays together, and a long path does not.
   - A soft hyphen is shown only where the line really breaks.
3. **A number is never broken.** That includes its currency and its unit, when there is a narrow space between them.
   1. ¬1 204.50¬ is one piece.
   2. ¬12 kg¬ is one piece.
   3. ¬12 kilograms¬ is two, because the word is long enough to stand alone.
4. **If even that is not enough, words are broken,** and the report of the document says so, with the page and the name of the column.
5. **The font size never changes.** The old renderer had a flag for it, ¬autoShrinkText¬, which nobody has set since 2024. I left the flag alone. It does nothing, and it says so in the log.

What I did *not* do is turn the page to landscape when a table is too wide. Two people asked for it in the ticket. It is a nice idea, and it changes the page numbers of everything that comes after, so it should be something that the author chooses.

### Merged cells

A cell that goes over several columns has no column of its own to ask for space. The order is:

- First every column gets what its single cells need.
- Then each merged cell is looked at, from the one with the fewest columns to the one with the most.
- If it needs more than its columns have together, the missing part is shared between them, **in proportion to what they have already**.

The last point matters. With equal shares, a merged title above a narrow number and a wide text made the number column too wide, and the text broke for no reason. Here is the same table with both ways, at 451 points:

| Way to share | Number | Text | Lines in the text | Height of the table |
|---|--:|--:|--:|--:|
| Equal | 131.0 | 320.0 | 7 | 214.5 |
| In proportion | 52.5 | 398.5 | 5 | 166.5 |

### Rows that are taller than a page

There are four of them in the fixtures. A row is cut between two lines of text, never through one. The borders on the left and the right go on, the one at the bottom is drawn only at the real end, and the repeated header is above each part. If a cell has a picture that is taller than the page, it is scaled down. That was so before.

## What I tested

The whole suite passes: 1,182 tests, 46 of them new. The visual comparison has 214 documents, and I looked at every picture that changed.

| Group of fixtures | Documents | Changed | Looked at | Better | Same | Worse |
|---|--:|--:|--:|--:|--:|--:|
| Plain tables | 58 | 0 | 0 | 0 | 58 | 0 |
| Wide tables | 37 | 22 | 22 | 22 | 15 | 0 |
| Repeated headers | 29 | 9 | 9 | 9 | 20 | 0 |
| Merged cells | 24 | 11 | 11 | 8 | 16 | 0 |
| Tables in lists | 17 | 0 | 0 | 0 | 17 | 0 |
| Right to left | 12 | 3 | 3 | 2 | 10 | 0 |
| No tables at all | 37 | 0 | 0 | 0 | 37 | 0 |

If you add up the line for merged cells you get 24 only when three of the eleven count as "same": their columns moved by less than a point. I accepted the new pictures for those, because the new widths are the ones that the rules say.

### The new tests

Most of them are in ¬test/layout/plan-columns.test.ts¬. They check rules and not numbers, so they will not have to be changed each time somebody touches a font:

¬¬¬ts
describe('the plan of a table', () => {
  it.each(EVERY_FIXTURE)('has one set of edges for all pages: %s', (name) => {
    const fragments = breakTable(tableIn(name), A4);
    for (const { plan } of fragments) expect(plan).toBe(fragments[0].plan);
  });

  it.each(EVERY_FIXTURE)('stays inside of the content box: %s', (name) => {
    const { edges } = planColumns(tableIn(name), A4.contentWidth);
    expect(edges.at(-1)).toBeLessThanOrEqual(A4.contentWidth + EPSILON);
  });

  it('breaks no word while there is another way', () => {
    const table = tableOf({ columns: ['A', 'B'], rows: [['one two three', 'four']] });
    expect(planColumns(table, 60).because).toBe('shrunk');
    expect(planColumns(table, 20).because).toBe('forced');
  });
});
¬¬¬

I also wrote a test with random tables. It makes 2,000 of them from a fixed seed, with up to twelve columns and with merged cells, and checks that:

- the edges only ever go up,
- the last edge is the width of the table,
- no cell is narrower than its longest piece, unless the plan says ¬forced¬,
- the same table gives the same plan when its rows are in another order.

The last one failed the first time. ¬widestOf()¬ kept the width of the *first* cell when two were equal within a rounding error, and the error was different each way round. Widths are rounded to a hundredth of a point now, before they are compared.

### How long it takes

Measuring once and not once for each page is faster, which I did not plan. These are the medians of 20 runs on my side, in milliseconds. Your machine will give other numbers, but the order should be the same:

| Document | Pages | Before | After | Less |
|---|--:|--:|--:|--:|
| ¬part-list-de.qb¬ | 14 | 412 | 268 | 35% |
| ¬price-list-2026.qb¬ | 96 | 3,870 | 1,944 | 50% |
| ¬annual-report.qb¬ | 212 | 5,105 | 4,790 | 6% |
| ¬letter.qb¬ | 1 | 31 | 31 | 0% |
| ¬timetable-wide.qb¬ | 8 | 655 | 301 | 54% |

The annual report hardly changes, because it has pictures and few tables.

The memory is a little higher, because the plan of a table is kept until its last page is painted. For the price list that is 41 kB more at the peak of 310 MB. I would not do anything about it.

## Two things that I found on the way

They are not part of this change, and I have not touched them.

### The preview and the service use different fonts

The preview in the editor measures with the fonts of the browser. The service measures with the files in ¬assets/fonts¬. For most text the difference is below half a point for each line. For the condensed font it is up to 4 points, because the browser takes the variable one and the service the static one:

- ¬assets/fonts/Condensed-Regular.ttf¬ is version 2.1,
- the editor loads version 3.0 from its own folder,
- between the two, the figures got wider, so that they line up in columns.

You notice it exactly in tables, and exactly when they are almost as wide as the page. A table can break in the service and not in the preview. I think it deserves a ticket of its own. The fix is to copy one file, and then about 90 pictures of the visual comparison change a little.

### ¬renderToStream()¬ never ends when the client hangs up

While I was measuring, I stopped one run with Ctrl+C, and the process of the service went on with one core at 100%. The loop in ¬src/service/stream.ts¬ waits for ¬drain¬ and does not look at ¬close¬:

¬¬¬ts
for (const chunk of document.chunks()) {
  if (!response.write(chunk)) {
    // If the client is gone, this never comes.
    await once(response, 'drain');
  }
}
¬¬¬

With ¬Promise.race([once(response, 'drain'), once(response, 'close')])¬ and a check of ¬response.destroyed¬ it ends. I did not put it into this branch, because it has nothing to do with tables and somebody should think about what happens to the half document in the cache.

## How to try it yourself

You need nothing but the branch. The fixtures are in the repository, and the command makes a folder with the old page, the new page and the difference:

¬¬¬sh
git switch fix/table-overflow
pnpm install --frozen-lockfile
pnpm render fixtures/tables/part-list-de.qb --out out/new.pdf
pnpm render fixtures/tables/part-list-de.qb --out out/old.pdf --layout=legacy
pnpm compare out/old.pdf out/new.pdf --pages=1-4 --open
¬¬¬

¬--layout=legacy¬ is there for two weeks only, for exactly this comparison. I put a date on it, and a test that fails after that date, so that it does not stay for ever.

If you want to see the plan of a table, there is an overlay. It draws the edges in blue and writes above each column how it got its width:

¬¬¬sh
QUILL_DEBUG=plan pnpm render fixtures/tables/timetable-wide.qb --out out/plan.pdf --pages=3
¬¬¬

The line in the log for the same table looks like this. It is long, because all of the widths are in it:

¬¬¬json
{"level":"debug","at":"2026-12-30T12:31:07.114Z","event":"table-planned","table":"t-0031","because":"shrunk","available":451.28,"natural":688.4,"columns":9,"edges":[0,38.5,96.12,153.74,211.36,268.98,326.6,384.22,417.75,451.28],"wanted":[38.5,112.4,104.2,98.7,97.1,88.3,81.7,33.75,33.75],"least":[38.5,41.2,39.8,44.1,40,37.6,35.2,33.75,33.75],"rounds":6,"ms":0.8}
¬¬¬

### What to look for

Start with these five. They are the ones that changed most:

1. ¬part-list-de.qb¬, pages 2 and 3
   - The price is there again.
   - The supplier breaks at the hyphen and not in the middle.
2. ¬price-list-2026.qb¬, page 41
   - Before, the column *Unit* was three times as wide as it had to be.
   - Now *Description* has that room, and the list is four pages shorter.
3. ¬timetable-wide.qb¬, all pages
   - All nine columns of the week are the same width.
   - The two columns at the end have only times, so they are narrow.
4. ¬contract-annex.qb¬, page 7
   - It has a merged title above a number and a text.
   - The border below the title is one line. It was two, half a point apart.
5. ¬minutes-rtl.qb¬, page 1
   - The first column is on the right.
   - Its edge is the right edge of the page and no longer 0.4 points beside it.

## What happens to documents that exist already

This is the part where I am least sure, and where I would like you to think along. A document has no layout in it, so it gets the new one the next time that somebody renders it. For most of them that is what you want. For a few it is not:

- **Signed documents** keep their PDF, and nobody renders them again. They do not change.
- **Drafts** change. That is fine, because somebody is still working on them.
- **Published documents with a table of contents** can get other page numbers. If somebody has printed version 1 and says "see page 12", it can be page 11 in the new one.
- **Documents in the archive** are rendered again when somebody downloads them, because we throw the PDF away after 90 days. So a document from last year can look different from the copy that the customer has.

I see three ways to deal with the last two:

### A. Change everything at once

Nothing to build. The release notes say it. In the fixtures, 31 of 214 documents change, and 7 of them get another number of pages. All seven get shorter.

### B. Keep the old layout for old documents

Each document remembers the version of the layout that it was published with. The renderer then has both for as long as there is such a document, and that is for ever:

- two ways to lay out a table, both tested, both with their own pictures,
- a field in the document format, which the editor has to keep when it saves,
- and a question for support each time that two documents look different.

### C. Keep the PDF of a published document

The PDF is kept with the document and not thrown away after 90 days. It is the only way in which the customer always gets exactly what he had. It costs storage:

| | Documents | Average size | Together |
|---|--:|--:|--:|
| Published in 2025 | 18,400 | 410 kB | 7.5 GB |
| Published in 2026 | 26,900 | 455 kB | 12.2 GB |
| Expected for 2027 | 35,000 | 460 kB | 16.1 GB |

My advice is **C, with A until then**. The storage is small, and C also helps with every later change of the layout, not only with this one. B looks like the careful way, and it is the one that we would still be paying for in three years.

## The order of the commits

There are seven. Each one builds and passes the tests by itself, so you can read them one after the other:

1. ¬test: a wide table with a repeated header, which fails¬
   The smallest table from above, and the picture as it should be. Red until the fourth commit.
2. ¬refactor: a table fragment has a plan in place of four numbers¬
   No change of behaviour. All pictures are the same, byte for byte.
3. ¬feat: the widest columns give first¬
   The new ¬shrink()¬. This is the one where most of the pictures change.
4. ¬fix: the widths of a table are decided once¬
   The fix itself. It is 23 lines.
5. ¬fix: a header that breaks into two lines counts with both¬
   The overlap with the footer.
6. ¬feat: a report says when words of a table had to be broken¬
   The warning for the plans that are ¬forced¬.
7. ¬docs: how a table gets its widths¬
   The rules, and a picture of a table with its edges.

If you would rather not have number 3 in the same release, it can wait. Numbers 1, 2, 4 and 5 fix the bug without it. The tables are then right, and only less pretty.

## What can still go wrong

- **A theme with very wide paddings.** The padding of a cell counts as a part of its least width. With the theme *Spacious*, twelve columns need 288 points for the padding alone. Two of the customer themes are wider than that, and I have them only as a screenshot. Could somebody render one wide table with each of them?
- **Cells with a formula.** The width of a formula is known only after it was typeset, and that happens later, in a worker. ¬measureTable()¬ uses an estimate until then. It was so before. The estimate is good for short formulas and up to 20% too small for long ones, so a long formula in a narrow table can still touch the border.
- **Right to left.** I can see that the columns are in the right order and that the edges fit. I cannot read the text, so somebody who can should look at ¬minutes-rtl.qb¬ and ¬invoice-rtl.qb¬.
- **Windows.** I ran everything on Linux. The fonts come from the repository, so the widths should be the same. CI will say so, and until it has, I would not call it done.

## What I tried first and threw away

It may save somebody an afternoon to know what does not work.

**Laying out the header again for each page.** This was my first idea, and it is the smallest change: call ¬layoutRows()¬ for the header inside of the loop. The price comes back. But the columns still jump from page to page, because each page has its own widths. On page 2 of the part list the supplier is half as wide as on page 1. Nobody would call that a table.

**Measuring only the first page.** It is what most people expect when they look at page 1, and it is wrong for the same reason as the old code. The widest cell of the price list is on page 88.

**Measuring a sample.** I took every tenth row, to save time. It was right for 209 of the 214 documents. For the other five a word was broken that did not have to be, and the time that it saved was 0.3 seconds for the longest list. Not worth five wrong pages.

**Letting the widths differ by up to a point.** The idea was to keep the cache of each page warm. It made the borders of two pages of one table differ by a hair, and you only see it when you turn the pages quickly. I saw it, and after that I could not stop seeing it.

**A solver.** There is a nice way to say all of this as a linear program, with the height of the table as the thing to make small. I wrote it in 40 lines and it gave beautiful tables. It also took 1.9 seconds for 41 columns, and a change of one letter could move every column of the table. Somebody who types in the editor would see the table dance.

## Every document that was wrong before

These are the 31, with what was wrong and with the number of pages before and after:

| Document | What was wrong | Before | After |
|---|---|--:|--:|
| ¬part-list-de¬ | No price from page 2 on | 14 | 14 |
| ¬part-list-de-small¬ | The same, on page 2 alone | 2 | 2 |
| ¬part-list-fi¬ | No price, and half of the unit | 15 | 14 |
| ¬part-list-hu¬ | No price on 3 of 12 pages | 12 | 12 |
| ¬price-list-2024¬ | The discount was cut at its right edge | 88 | 86 |
| ¬price-list-2025¬ | The same | 91 | 88 |
| ¬price-list-2026¬ | The same, and *Unit* was far too wide | 96 | 92 |
| ¬price-list-dealers¬ | The last two columns were missing | 44 | 42 |
| ¬timetable-wide¬ | The columns of a week had nine different widths | 8 | 8 |
| ¬timetable-night¬ | Sunday was missing | 3 | 3 |
| ¬timetable-tram¬ | The header ran into the first row | 5 | 5 |
| ¬contract-annex¬ | Two borders below a merged title | 11 | 11 |
| ¬contract-annex-long¬ | The same, and a footer in the table | 23 | 23 |
| ¬contract-lease¬ | A footer in the table | 9 | 9 |
| ¬inventory-room¬ | The number of a room was broken into two lines | 6 | 5 |
| ¬inventory-tools¬ | The same | 7 | 6 |
| ¬inventory-merged¬ | A merged cell was wider than its columns | 7 | 7 |
| ¬lab-results¬ | The unit was missing, which is the worst one here | 4 | 4 |
| ¬lab-results-long¬ | The same, on 9 of 10 pages | 10 | 10 |
| ¬exam-grades¬ | The grade was cut in the middle | 2 | 2 |
| ¬survey-matrix¬ | The last answer was missing | 5 | 5 |
| ¬survey-matrix-41¬ | 41 columns, of which 38 could be seen | 3 | 3 |
| ¬menu-week¬ | The allergens were cut | 1 | 1 |
| ¬packing-list¬ | The weight was missing from page 2 on | 4 | 4 |
| ¬customs-form¬ | The code of the goods was broken | 2 | 2 |
| ¬energy-report¬ | A merged title was 0.5 points beside its columns | 17 | 17 |
| ¬energy-report-q3¬ | The same | 6 | 6 |
| ¬minutes-rtl¬ | The first column was beside the edge of the page | 2 | 2 |
| ¬invoice-rtl¬ | The sum was cut on the left | 1 | 1 |
| ¬nested-five¬ | The innermost table was wider than its cell | 1 | 1 |
| ¬letter-with-table¬ | A border was 0.3 points too long | 2 | 2 |

¬lab-results¬ is a fixture that we made up. But if a real document looks like it, somebody has read a value without its unit. I would write to the customers who use the template *Laboratory*, and not wait until they find it in the release notes.

## How the planning grows

One more measurement, because rule 2 sounds as if it could get slow. It is the time for ¬planColumns()¬ alone, without measuring the texts, in microseconds and for tables that do not fit:

- 4 columns: 2
- 8 columns: 5
- 16 columns: 17
- 32 columns: 61
- 64 columns: 240
- 128 columns: 955

So it grows with the square of the columns, as it should, and a table of 128 columns still costs less than one line of text costs to shape. Nobody has to look at this again before somebody prints a spreadsheet.

## Questions that somebody will ask in the review

### Why is the plan frozen, when it is never changed?

Because it was changed, in three places, until last week. ¬applyTheme()¬ added the padding of the theme to each width after the measuring. ¬paintBorders()¬ rounded the edges to whole pixels for the preview and wrote them back. And the old ¬mergeFragments()¬ set the width of the first fragment to that of the second. All three were harmless as long as every page made its own widths. With one plan for the whole table, each of them would change pages that are painted already.

I found the first two by reading. I found the third because ¬Object.freeze¬ made a test fail that had nothing to do with tables. So it stays.

### Why not use the algorithm of CSS?

I looked at it, because it would be nice to say "it is the same as in a browser". The automatic layout of tables in CSS is described in a part of the specification that says itself that it is not normative, and the browsers differ in the details:

- They share the missing space by the *difference* between the least and the widest width. For our part lists that makes the number columns too narrow, because their difference is small and still counts.
- They need to know the percent widths before anything else. We have none.
- They never break a word, but let the table grow. On paper there is nowhere to grow to.

Ours is simpler, and the rules fit on one page. If we ever get percent widths, we should look again.

### Is 0.01 points not too fine for rounding?

It is finer than any printer. It is there so that two equal cells are equal, and not for the eye. I tried 0.1 first. With 41 columns the errors add up to two points, and then the right border of the table is visibly beside the text above it.

### What about tables inside of tables?

They work, because the inner one gets the width of its cell as its page. There is one thing to know: the outer table asks the inner one for its least and its widest width, and it asks only once. A table that is five levels deep is measured five times, and not two to the power of five times as before. The fixture ¬nested-five.qb¬ went from 2.2 seconds to 40 milliseconds, and I am a little embarrassed for all of us that nobody had noticed.

## The long version of the fix

This is for whoever has to change it next. Everybody else can go on to the last section.

The layout of a table has four phases now, and the data goes one way only:

1. **Collect.** Every cell says how narrow and how wide it can be.
   - A text asks the shaper for its longest piece and for its longest line.
   - A picture says its own width twice, or the width that the author gave it.
   - A list asks each of its items, and adds the room for its marks:
     - a point needs 12 points,
     - a number needs the width of the *largest* number in the list,
       - so a list with 9 items is narrower than one with 10,
       - and a list that begins at 95 is as wide as one that begins at 995 only when it has more than four items.
     - a list with its own mark needs the width of that mark.
   - A table asks itself, see above.
2. **Plan.** From these pairs of numbers, and the width of the page, to the edges. This is the only phase that decides anything.
3. **Lay out.** Each cell is broken into lines for the width that the plan gives it. Cells that are equal in text, style and width share one result.
4. **Cut.** The rows are put onto pages. No width is asked for, and none is changed.

The third phase is where the time goes, so here is what the cache does. The key has everything that can change a line break:

¬¬¬ts
const keyOf = (cell: CellNode, width: number, style: CellStyle): string =>
  [cell.textHash, style.font.id, style.font.size, style.letterSpacing, style.hyphenate ? cell.language : 'none', style.direction, Math.round(width * 100)].join('|');
¬¬¬

Language counts only when words may be broken. Otherwise the same number in a German and in an English cell would be laid out twice. In the price list, 61% of all cells come from the cache, most of them numbers and units.

### A worked example

Four columns on a page of 300 points. The pairs are *least* and *widest*:

| Column | Least | Widest |
|---|--:|--:|
| Number | 20 | 20 |
| Name | 45 | 160 |
| Note | 50 | 190 |
| Price | 40 | 40 |

Together they want 410, so 110 have to go.

- **Round 1.** The widest is *Note* with 190. The next one is *Name* with 160. So *Note* gives 30. Left: 80.
- **Round 2.** Both are at 160 now. The next one below is *Price* with 40, and the least of the two is 50 and 45. Each of them can give up to 110, and 40 each is enough. Left: 0.

The result is 20, 120, 120 and 40, which is exactly 300. Two rounds, and no column with a number has lost anything. The old code took 27% from each of them: 14.6, 117.1, 139 and 29.3. The number of a row did not fit into 14.6, so it broke, and every row was two lines tall.

### What the report says

When a plan is ¬forced¬, the report of the document has one entry for each table, and not one for each word:

¬¬¬json
{
  "kind": "table-too-wide",
  "severity": "warning",
  "page": 7,
  "table": "Prices by region",
  "columns": ["Region", "Distributor"],
  "missing": 63.5,
  "advice": "Remove a column, or set the page to landscape."
}
¬¬¬

The editor shows it in the list of hints, next to the ones for missing alternative texts. I have not changed the editor for that. It shows every entry that has an ¬advice¬.

## Checks that you can tick off

- [x] The document of the customer renders with all of its prices
- [x] All 214 fixtures stay inside of the content box
- [x] No picture is worse than before
- [x] The suite passes, and so do the types and the linter
- [x] The rules are written down in ¬docs/tables.md¬
- [ ] Somebody has looked at the two documents that are right to left
- [ ] The two customer themes with wide paddings
- [ ] CI on Windows

## The output of the last run

I have left out the lines of the files that did not change:

¬¬¬text
> quillbase-document-renderer-service@4.7.0 test
> vitest run --reporter=verbose

 ✓ test/layout/plan-columns.test.ts (31 tests) 212ms
   ✓ the plan of a table > has one set of edges for all pages: part-list-de 9ms
   ✓ the plan of a table > has one set of edges for all pages: price-list-2026 31ms
   ✓ the plan of a table > has one set of edges for all pages: timetable-wide 7ms
   ✓ the plan of a table > stays inside of the content box: contract-annex 4ms
   ✓ the plan of a table > breaks no word while there is another way 1ms
   ✓ the plan of a table > gives a merged cell what its columns lack, in proportion 1ms
   ✓ the plan of a table > is the same for the same rows in another order 88ms
 ✓ test/layout/shrink.test.ts (9 tests) 14ms
   ✓ takes from the widest first 1ms
   ✓ stops at the least width of each column 1ms
   ✓ never needs more than two rounds for each column 9ms
 ✓ test/layout/break-table.test.ts (17 tests) 96ms
   ✓ repeats the header with the widths of the body 3ms
   ✓ counts both lines of a header that breaks 2ms
   ✓ cuts a row that is taller than a page between two lines 5ms
 ✓ test/paint/table-painter.test.ts (12 tests) 41ms
 ✓ test/service/report.test.ts (6 tests) 18ms
 ✓ test/visual/all.test.ts (214 tests) 48211ms

 Test Files  63 passed (63)
      Tests  1182 passed (1182)
   Start at  12:33:40
   Duration  52.90s (transform 2.11s, setup 410ms, collect 6.02s, tests 49.77s)
¬¬¬

And the comparison, with the pictures that changed most at the top. The number is the share of pixels that are different:

¬¬¬text
timetable-wide      p.1-8    14.82 %   accepted
price-list-2026     p.1-92   11.07 %   accepted   4 pages less
part-list-de        p.2-14    9.46 %   accepted
contract-annex      p.7       6.30 %   accepted
invoice-rtl         p.1       3.11 %   accepted
minutes-rtl         p.1       2.95 %   accepted
nested-five         p.1       0.38 %   accepted
letter-with-table   p.2       0.07 %   accepted   a border moved by 0.3 pt
¬¬¬

## The words that I use in the code

There were four words for the same thing, and that is a part of how this bug came about. I have gone through the package and use each of these for one thing only:

- **Edge**: a place on the line from left to right, in points, counted from the left edge of the table. Also for right to left. ¬edges[0]¬ is always 0.
- **Width**: the distance between two edges. It is never stored, and always worked out from the edges. So there is nothing that can disagree.
- **Least** and **widest**: how narrow a cell can be without breaking a word, and how wide it is when no line breaks. The old names were ¬min¬, ¬minContent¬, ¬hard¬ and ¬w0¬.
- **Available**: what the page has for the table, without its margins. The old name was ¬contentWidth¬ in one file and ¬pageWidth¬ in another, and in the second one it was wrong.
- **Plan**: the edges, and how they came about.
- **Fragment**: the part of a table that is on one page. It has rows and a plan, and it decides nothing.

If you see one of the old names in a pull request, it comes from a branch that is older than this one. ¬fix/table-footer¬ and ¬feature/column-groups¬ both have some. I have looked at the two of them:

1. ¬fix/table-footer¬ changes ¬headerHeight¬ in a way that is not needed any more.
   - Its test is good, and it passes with my change.
   - I would take the test, and close the rest.
2. ¬feature/column-groups¬ adds a second row to the header, for groups of columns.
   - It calls ¬fitColumns()¬ twice more, so it will not compile after the merge.
   - What it wants is a merged cell in the header, and that works now without any new code:

¬¬¬ts
const header = [
  [{ text: 'Delivery', span: 2 }, { text: 'Invoice', span: 3 }],
  ['Date', 'Weight', 'Number', 'Date', 'Sum'],
];
¬¬¬

   - So most of that branch can go. Its author should decide that, and not me.

## What I would do next

None of this is urgent, and none of it is in this branch. In the order in which I would do it:

1. Copy the condensed font, so that the preview and the service agree. Half a day, most of it for looking at pictures.
2. End ¬renderToStream()¬ when the client hangs up. Two hours with a test.
3. Keep the PDF of a published document. Three days, and somebody has to say for how long.
4. Put the width of a formula into the plan, as soon as it is known. I do not know how long that takes. The worker answers after the plan is made, so it means a second plan, and a second plan is what this whole change gets rid of. It needs a good idea first.
5. Read the other places where a comment says that something is cheap. There are eleven of them in ¬src/layout¬. I have looked at four:
   - ¬lineHeightOf()¬ is cheap, and always the same.
   - ¬marksOf()¬ is cheap, and always the same.
   - ¬anchorsIn()¬ is neither. It goes through the whole document, and it is called for each picture. In the annual report that is 340 times.
   - ¬pageOf()¬ is cheap, and its answer changes while the pages are made. Whoever calls it too early gets the page of the round before. I think that is why a cross reference is sometimes one page off, and nobody could ever say when.

---

## Words for the release notes

If you want to use them, here is a text that says what somebody who writes documents will notice, and nothing about plans and edges:

> **Tables that are wider than the page are complete again.** When the header of a table repeated on the next page, the last column could be missing there. It is fixed for all documents, also for those that exist already, as soon as they are rendered again.
>
> **Wide tables use their space better.** Columns with numbers keep their width, and columns with long texts give some of theirs. Some documents get shorter by that, so check the page numbers that you have written by hand.
>
> **A hint tells you when a table is too wide.** When even the longest words do not fit, they are broken, and the list of hints names the page and the columns.

And for the people who use the service and not the editor:

- ¬POST /render¬ has one new kind of entry in ¬report¬: ¬table-too-wide¬. Whoever goes through the list with a ¬switch¬ and fails for a kind that is not known has to add it.
- ¬TableFragment.widths¬ is gone from the types. It was marked as internal, and no package that I can see reads it.
- ¬--layout=legacy¬ exists until 15 January 2027. Do not build on it.

## If it has to be taken back

One commit turns the new layout off: reverting number 4 and number 3, in this order. Number 2 can stay, because it changes nothing by itself. I tried it on a copy of the branch:

¬¬¬sh
git revert --no-edit 7c1e0aa 2f9b6d4
pnpm test -- test/visual
# 214 passed, with the pictures of before
¬¬¬

The documents need nothing, because no layout is stored. The cache of the service has to be emptied once, or it goes on with the new pages for up to 90 days:

1. Open the page of the service in the admin tool.
2. Choose *Cache*, and then *Rendered documents*.
3. Press *Empty*. It takes about a minute, and the service answers slower for a while after it.

## What I need from you

Four things, and only the first one stops the merge:

1. **Is it right that spaces are used before words are broken, also in the narrow columns?** It is rule 2 above. I think so, but it makes the part lists 3% longer.
2. **A, B or C** for documents that exist already. I would go on with A in this branch and write a ticket for C.
3. **May I write the two tickets** for the fonts of the preview and for ¬renderToStream()¬? I have the text for both.
4. **Who can read the two documents that are right to left?** Ten minutes are enough.

I have not pushed the branch. Everything is committed in the folder of this session, and the folder ¬out/¬ has the PDFs of all five documents from the list above, before and after.
`;
