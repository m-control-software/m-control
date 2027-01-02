import { describe, expect, it } from 'vitest';
import { type Block, type Inline, parseText } from '../src/session/markdown';

/** A tree as one line, so that a whole table of texts can be read: `p(a b(c))`. */
const inlines = (all: readonly Inline[]): string =>
  all
    .map((one) => {
      if (one.is === 'text') return one.text;
      if (one.is === 'code') return `code(${one.text})`;
      return `${one.is}(${inlines(one.in)})`;
    })
    .join('');
const cells = (row: readonly (readonly Inline[])[]) =>
  row.map(inlines).join('|');
function shown(all: readonly Block[]): string {
  return all
    .map((one) => {
      switch (one.is) {
        case 'text':
          return `p(${inlines(one.in)})`;
        case 'heading':
          return `h${one.level}(${inlines(one.in)})`;
        case 'list':
          return `${one.from === null ? 'ul' : `ol${one.from}`}(${one.items.map((item) => `li(${shown(item)})`).join(' ')})`;
        case 'code':
          return `pre[${one.language}](${one.text})`;
        case 'quote':
          return `quote(${shown(one.in)})`;
        case 'table':
          return `table(${[one.head, ...one.rows].map(cells).join(' / ')})`;
        case 'line':
          return 'line';
        case 'plain':
          return `plain(${one.text})`;
      }
    })
    .join(' ');
}
const of = (text: string) => shown(parseText(text).blocks);

describe('the forms of a text', () => {
  it.each([
    ['nothing', '', ''],
    ['one line', 'Done.', 'p(Done.)'],
    ['a line break stays', 'One.\nTwo.', 'p(One.\nTwo.)'],
    ['the line ends of Windows', 'One.\r\n\r\nTwo.', 'p(One.) p(Two.)'],
    ['two paragraphs', 'One.\n\n\nTwo.', 'p(One.) p(Two.)'],
    ['a heading', '## Why it fails\nIt does.', 'h2(Why it fails) p(It does.)'],
    ['a heading with marks at its end', '# A ##', 'h1(A)'],
    ['a deep heading', '###### A', 'h3(A)'],
    ['no heading without a space', '#42 is open', 'p(#42 is open)'],
    ['a line', 'a\n\n---\n\nb', 'p(a) line p(b)'],
    ['a line right below a text', 'a\n---\nb', 'p(a) line p(b)'],
    ['a line of stars', '* * *', 'line'],
    ['a list', '- a\n- b', 'ul(li(p(a)) li(p(b)))'],
    ['a list of stars', '* a\n* b', 'ul(li(p(a)) li(p(b)))'],
    ['a list below a text', 'So:\n- a', 'p(So:) ul(li(p(a)))'],
    ['a list with air', '- a\n\n- b\n\nEnd.', 'ul(li(p(a)) li(p(b))) p(End.)'],
    ['a numbered list', '1. a\n2. b', 'ol1(li(p(a)) li(p(b)))'],
    ['a list that begins later', '3) a\n4) b', 'ol3(li(p(a)) li(p(b)))'],
    [
      'a year is no list',
      'It was\n2026. Then it broke.',
      'p(It was\n2026. Then it broke.)',
    ],
    ['two kinds of list', '- a\n1. b', 'ul(li(p(a))) ol1(li(p(b)))'],
    [
      'an item that goes on in the next line',
      '- The first\n  goes on\n- b',
      'ul(li(p(The first\ngoes on)) li(p(b)))',
    ],
    ['one that goes on without a space', '- a\nb', 'ul(li(p(a\nb)))'],
    [
      'a list in a list',
      '- a\n  - b\n    - c\n- d',
      'ul(li(p(a) ul(li(p(b) ul(li(p(c)))))) li(p(d)))',
    ],
    [
      'points below a number, with two spaces',
      '1. a\n  - b\n2. c',
      'ol1(li(p(a) ul(li(p(b)))) li(p(c)))',
    ],
    [
      'code in an item that goes on',
      '- Run\n  this:\n\n  ```sh\n  pnpm build\n    more\n  ```\n- b',
      'ul(li(p(Run\nthis:) pre[sh](pnpm build\n  more)) li(p(b)))',
    ],
    ['code', '```ts\nlet a = 1;\n\nb\n```\nc', 'pre[ts](let a = 1;\n\nb) p(c)'],
    [
      'code with marks in it',
      '```\n- a\n# b\n**c**\n```',
      'pre[](- a\n# b\n**c**)',
    ],
    ['code without an end', 'a\n```\nb\nc', 'p(a) pre[](b\nc)'],
    ['code in longer marks', '````\n```\n````', 'pre[](```)'],
    ['a quote', '> a\n> b\n\nc', 'quote(p(a\nb)) p(c)'],
    ['a list in a quote', '> - a\n> - b', 'quote(ul(li(p(a)) li(p(b))))'],
    [
      'a table',
      '| a | b |\n|---|:-:|\n| 1 | **2** |\n\nc',
      'table(a|b / 1|bold(2)) p(c)',
    ],
    ['a table without edges', 'a | b\n--- | ---\n1 | 2', 'table(a|b / 1|2)'],
    ['a pipe in a cell', '|a|\n|-|\n|`x \\| y`|', 'table(a / code(x | y))'],
    ['a row that is longer', '|a|\n|-|\n|1|2|', 'table(a / 1|2)'],
    ['no table without its second line', '| a |\nb', 'p(| a |\nb)'],
    ['code in a line', 'Run `a *b*` now', 'p(Run code(a *b*) now)'],
    ['code with a mark in it', '`` a`b ``', 'p(code(a`b))'],
    ['code that does not end', 'a ` b', 'p(a ` b)'],
    [
      'bold and italic',
      '**a** and *b* and _c_',
      'p(bold(a) and italic(b) and italic(c))',
    ],
    ['both', '***a***', 'p(italic(bold(a)))'],
    ['italic in bold', '**a *b* c**', 'p(bold(a italic(b) c))'],
    ['code in bold', '**`a` b**', 'p(bold(code(a) b))'],
    ['bold that does not end', '**a and **b**', 'p(**a and bold(b))'],
    ['bold over the line', '**a\nb**', 'p(bold(a\nb))'],
    [
      'names with a line in them',
      'a_b_c and __init__.py',
      'p(a_b_c and __init__.py)',
    ],
    ['patterns of files', 'src/*.ts, lib/*.js', 'p(src/*.ts, lib/*.js)'],
    ['a product', '2 * 3 * 4', 'p(2 * 3 * 4)'],
    ['a mark that is meant', '\\*a\\*', 'p(\\*a\\*)'],
  ])('%s', (_what, text, expected) => {
    expect(of(text)).toBe(expected);
  });

  it('a list is four levels deep, and what is deeper is as it was written', () => {
    const deep = Array.from(
      { length: 50 },
      (_, i) => `${'  '.repeat(i)}- ${i}`
    ).join('\n');
    const tree = of(deep);
    expect(tree.match(/ul\(/g)).toHaveLength(4);
    for (let i = 0; i < 50; i++) expect(tree).toContain(`${i}`);
    expect(tree).toContain('- 49');
  });
});

describe('what could lead somewhere is text', () => {
  it.each([
    [
      'a link shows where it leads',
      'See [the docs](https://example.com/a_b_c).',
      'p(See the docs (https://example.com/a_b_c).)',
    ],
    [
      'one that is its own address',
      '[https://a.b](https://a.b)',
      'p(https://a.b)',
    ],
    [
      'one that would run',
      '[x](javascript:alert(1))',
      'p(x (javascript:alert(1)))',
    ],
    ['bold in its label', '[**a**](b)', 'p(bold(a) (b))'],
    ['bold around it', '**[a](b)**', 'p(bold(a (b)))'],
    ['brackets that are no link', 'a[0](b', 'p(a[0](b)'],
    ['a label alone', '[a] and [b][c]', 'p([a] and [b][c])'],
    ['a picture', '![a](https://x.y/z.png)', 'p(![a](https://x.y/z.png))'],
    [
      'HTML',
      '<script>alert(1)</script>\n<img src=x onerror=y>',
      'p(<script>alert(1)</script>\n<img src=x onerror=y>)',
    ],
    ['an address in angles', '<https://a.b>', 'p(<https://a.b>)'],
  ])('%s', (_what, text, expected) => {
    expect(of(text)).toBe(expected);
  });
});

/** What an element is made for. A text is none. */
const count = (all: readonly (Block | Inline)[]): number =>
  all.reduce((sum, one) => {
    switch (one.is) {
      case 'text':
        return 'in' in one ? sum + 1 + count(one.in) : sum;
      case 'heading':
      case 'quote':
      case 'bold':
      case 'italic':
        return sum + 1 + count(one.in);
      case 'list':
        return one.items.reduce((n, item) => n + 1 + count(item), sum + 1);
      case 'table':
        return [one.head, ...one.rows].reduce(
          (n, row) => row.reduce((m, cell) => m + 1 + count(cell), n + 1),
          sum + 1
        );
      default:
        return sum + 1;
    }
  }, 0);

describe('no text can keep the page busy', () => {
  /** Each one is made to be slow for a parser that goes back. */
  const SLOW: [string, (length: number) => string][] = [
    ['one word', (n) => 'a'.repeat(n)],
    ['marks for bold that never end', (n) => '**a '.repeat(n / 4)],
    ['marks for italic that never end', (n) => '*a '.repeat(n / 3)],
    ['marks of both kinds', (n) => '**a *b _c '.repeat(n / 10)],
    ['only stars', (n) => '*'.repeat(n)],
    ['brackets', (n) => '['.repeat(n)],
    ['half links', (n) => '[a]('.repeat(n / 4)],
    ['links in links', (n) => '['.repeat(n / 2) + ']('.repeat(n / 4)],
    [
      'code marks of every length',
      (n) => {
        let text = '';
        for (let i = 1; text.length < n; i++) text += `${'`'.repeat(i)} `;
        return text;
      },
    ],
    [
      'a deep list',
      (n) => {
        let text = '';
        for (let i = 0; text.length < n; i++)
          text += `${' '.repeat(2 * i)}- a\n`;
        return text;
      },
    ],
    ['a deep quote', (n) => `${'> '.repeat(n / 2)}a`],
    ['short lines in a deep quote', (n) => '>>>>>>>>\n'.repeat(n / 9)],
    ['empty lines', (n) => `- a${'\n'.repeat(n)}- b`],
    ['empty lines and points', (n) => '- a\n\n\n\n'.repeat(n / 7)],
    ['the start of a table', (n) => '|a\n'.repeat(n / 3)],
    ['tables in tables', (n) => '|-|\n'.repeat(n / 4)],
    ['blanks', (n) => ' '.repeat(n) + 'a'],
    ['fences that never end', (n) => '- ```\n'.repeat(n / 6)],
  ];

  it.each(SLOW)('the steps grow with the length: %s', (_what, make) => {
    for (const length of [1000, 10_000, 100_000]) {
      const text = make(length);
      expect(parseText(text).steps).toBeLessThan(40 * text.length + 1000);
    }
  });

  it.each(SLOW)('nothing of it is lost: %s', (_what, make) => {
    const only = (text: string) => text.replace(/[^a]/g, '').length;
    const text = make(10_000);
    expect(only(JSON.stringify(parseText(text).blocks))).toBeGreaterThanOrEqual(
      only(text)
    );
  });

  it('makes 2,000 elements at most, and the rest is plain', () => {
    const text = Array.from({ length: 20_000 }, (_, i) => `\`${i}\``).join(' ');
    const { blocks } = parseText(text);
    expect(count(blocks)).toBeLessThanOrEqual(2000);
    expect(count(blocks)).toBeGreaterThan(1900);
    const tree = shown(blocks);
    expect(tree).toContain('code(1900)');
    expect(tree).toContain('`19998` `19999`');
  });

  it('also in one table with a very long line', () => {
    const line = (cell: string) => `|${cell}`.repeat(5000);
    for (const text of [
      [line('a'), line('-'), line('b')].join('\n'),
      ['|a|', '|-|', line('b')].join('\n'),
    ]) {
      const { blocks } = parseText(text);
      expect(count(blocks)).toBeLessThanOrEqual(2000);
      expect(shown(blocks).replace(/[^b]/g, '').length).toBeGreaterThanOrEqual(
        5000
      );
    }
  });

  it('also over many lists, tables and paragraphs', () => {
    const text = '- a\n  - b\n\n|a|b|\n|-|-|\n|1|2|\n\n> c\n\nd\n\n'.repeat(
      1000
    );
    const { blocks } = parseText(text);
    expect(count(blocks)).toBeLessThanOrEqual(2000);
    expect(blocks.at(-1)).toMatchObject({ is: 'plain' });
    expect(shown(blocks.slice(-1))).toMatch(/> c\n\nd\n*\)$/);
  });
});
