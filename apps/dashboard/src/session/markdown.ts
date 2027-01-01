/**
 * A text of a conversation as a tree of forms. It is hostile input: nothing of it is ever given to the
 * browser as markup, and the page makes every element of the tree itself (message.ts).
 *
 * It knows a small part of Markdown, and everything else stays as it was written. A link is its label and its
 * address, as text. A picture and HTML are the characters that they are.
 *
 * Two bounds keep a text from holding up the page, which would hide a wait: it looks at every character a fixed
 * number of times at most, with no pattern that can go back, and it makes `MOST_NODES` elements at most.
 */

export type Inline =
  | { is: 'text'; text: string }
  | { is: 'code'; text: string }
  | { is: 'bold' | 'italic'; in: readonly Inline[] };

export type Block =
  | { is: 'text'; in: readonly Inline[] }
  | { is: 'heading'; level: 1 | 2 | 3; in: readonly Inline[] }
  /** `from`: its first number. null: it has points. */
  | { is: 'list'; from: number | null; items: readonly (readonly Block[])[] }
  | { is: 'code'; language: string; text: string }
  | { is: 'quote'; in: readonly Block[] }
  | { is: 'table'; head: Row; rows: readonly Row[] }
  | { is: 'line' }
  /** What is left when there are enough elements. */
  | { is: 'plain'; text: string };
type Row = readonly (readonly Inline[])[];

export interface Parsed {
  blocks: readonly Block[];
  /** How often it has looked at a character, for the test of the first bound. */
  steps: number;
}

const MOST_NODES = 2000;
/** What is open when there are enough can still end: some lists and quotes, each with its rest. */
const FOR_THE_END = 20;
const LIST_LEVELS = 4;
const QUOTE_LEVELS = 3;

/** How deep a part is in lists and in quotes. */
interface Depth {
  lists: number;
  quotes: number;
}

export function parseText(text: string): Parsed {
  const parser = new Parser();
  const lines = text.replaceAll('\r\n', '\n').split('\n');
  const blocks = parser.blocks(lines, { lists: 0, quotes: 0 });
  return { blocks, steps: parser.steps + text.length };
}

const isBlank = (char: string | undefined) =>
  char === undefined || char === ' ' || char === '\n' || char === '\t';
const isDigit = (char: string | undefined) =>
  char !== undefined && char >= '0' && char <= '9';
/** What can stand next to a single mark for italic: in doubt it is a star or a part of a name. */
const isEdge = (char: string | undefined) =>
  isBlank(char) || '.,;:!?()[]{}"\'“”‘’…–—*'.includes(char!);

interface Marker {
  /** Where its text begins. */
  content: number;
  indent: number;
  from: number | null;
}

class Parser {
  steps = 0;
  private left = MOST_NODES - FOR_THE_END;

  // ----- Lines -----

  blocks(lines: readonly string[], depth: Depth): Block[] {
    const blocks: Block[] = [];
    let at = 0;
    while (at < lines.length) {
      if (this.left <= 0) {
        const text = lines.slice(at).join('\n');
        if (text.trim() !== '') blocks.push({ is: 'plain', text });
        break;
      }
      const line = lines[at];
      if (this.isEmpty(line)) {
        at += 1;
        continue;
      }
      const fence = this.fence(line);
      if (fence) {
        at = this.code(lines, at, fence, blocks);
        continue;
      }
      const level = this.heading(line);
      if (level > 0) {
        this.left -= 1;
        blocks.push({
          is: 'heading',
          level: Math.min(level, 3) as 1 | 2 | 3,
          in: this.inlines(this.headingText(line, level)),
        });
        at += 1;
        continue;
      }
      if (this.isRule(line)) {
        this.left -= 1;
        blocks.push({ is: 'line' });
        at += 1;
        continue;
      }
      if (depth.quotes < QUOTE_LEVELS && this.isQuote(line)) {
        at = this.quote(lines, at, depth, blocks);
        continue;
      }
      const marker = this.marker(line, depth);
      if (marker) {
        at = this.list(lines, at, marker, depth, blocks);
        continue;
      }
      if (this.isTable(line, lines[at + 1])) {
        at = this.table(lines, at, blocks);
        continue;
      }
      let end = at + 1;
      while (end < lines.length && !this.endsText(lines, end, depth)) end += 1;
      this.left -= 1;
      blocks.push({
        is: 'text',
        in: this.inlines(lines.slice(at, end).join('\n')),
      });
      at = end;
    }
    return blocks;
  }

  /** Whether the paragraph before this line ends there. */
  private endsText(lines: readonly string[], at: number, depth: Depth) {
    const line = lines[at];
    if (this.isEmpty(line) || this.fence(line) || this.heading(line) > 0)
      return true;
    if (this.isRule(line)) return true;
    if (depth.quotes < QUOTE_LEVELS && this.isQuote(line)) return true;
    const marker = this.marker(line, depth);
    // "2026." at the start of a line is a year.
    if (marker && (marker.from === null || marker.from === 1)) return true;
    return this.isTable(line, lines[at + 1]);
  }

  private indentOf(line: string): number {
    let at = 0;
    while (line[at] === ' ' || line[at] === '\t') at += 1;
    this.steps += at + 1;
    return at;
  }

  private isEmpty(line: string): boolean {
    return this.indentOf(line) === line.length;
  }

  private fence(line: string) {
    const indent = this.indentOf(line);
    const mark = line[indent];
    if (mark !== '`' && mark !== '~') return null;
    let at = indent;
    while (line[at] === mark) at += 1;
    this.steps += at - indent;
    const length = at - indent;
    if (length < 3) return null;
    const info = line.slice(at).trim();
    this.steps += info.length;
    // Code in a line, in three marks.
    if (mark === '`' && info.includes('`')) return null;
    return { indent, mark, length, language: info.split(' ', 1)[0] };
  }

  private code(
    lines: readonly string[],
    from: number,
    {
      indent,
      mark,
      length,
      language,
    }: { indent: number; mark: string; length: number; language: string },
    blocks: Block[]
  ): number {
    const text: string[] = [];
    let at = from + 1;
    for (; at < lines.length; at++) {
      const end = this.fence(lines[at]);
      if (end && end.mark === mark && end.length >= length && !end.language)
        break;
      text.push(lines[at].slice(Math.min(indent, this.indentOf(lines[at]))));
    }
    this.left -= 1;
    blocks.push({ is: 'code', language, text: text.join('\n') });
    return at + 1;
  }

  /** How many marks it has. 0: it is none. */
  private heading(line: string): number {
    let level = 0;
    while (line[level] === '#' && level < 7) level += 1;
    this.steps += level + 1;
    return level > 0 && level < 7 && isBlank(line[level]) ? level : 0;
  }

  private headingText(line: string, level: number): string {
    const text = line.slice(level).trim();
    let end = text.length;
    while (text[end - 1] === '#') end -= 1;
    this.steps += line.length;
    return end < text.length && isBlank(text[end - 1])
      ? text.slice(0, end).trimEnd()
      : text;
  }

  private isRule(line: string): boolean {
    let mark: string | undefined;
    let count = 0;
    for (const char of line) {
      this.steps += 1;
      if (char === ' ' || char === '\t') continue;
      if (char !== '-' && char !== '*' && char !== '_') return false;
      if (mark !== undefined && char !== mark) return false;
      mark = char;
      count += 1;
    }
    return count >= 3;
  }

  private isQuote(line: string): boolean {
    return line[this.indentOf(line)] === '>';
  }

  private quote(
    lines: readonly string[],
    from: number,
    depth: Depth,
    blocks: Block[]
  ): number {
    const inside: string[] = [];
    let at = from;
    for (; at < lines.length && this.isQuote(lines[at]); at++) {
      const start = this.indentOf(lines[at]) + 1;
      inside.push(
        lines[at].slice(lines[at][start] === ' ' ? start + 1 : start)
      );
    }
    this.left -= 1;
    blocks.push({
      is: 'quote',
      in: this.blocks(inside, { ...depth, quotes: depth.quotes + 1 }),
    });
    return at;
  }

  // ----- Lists -----

  private marker(line: string, { lists }: Depth): Marker | null {
    if (lists >= LIST_LEVELS) return null;
    const indent = this.indentOf(line);
    let at = indent;
    let from: number | null = null;
    if (line[at] === '-' || line[at] === '*' || line[at] === '+') at += 1;
    else {
      // More digits are no number of a list.
      while (isDigit(line[at]) && at - indent < 9) at += 1;
      if (at === indent || (line[at] !== '.' && line[at] !== ')')) return null;
      from = Number(line.slice(indent, at));
      at += 1;
    }
    this.steps += at - indent;
    if (line[at] !== ' ' && line[at] !== '\t') return null;
    while (isBlank(line[at]) && at < line.length) at += 1;
    this.steps += at - indent;
    // A point without a text is a dash.
    return at === line.length ? null : { content: at, indent, from };
  }

  private list(
    lines: readonly string[],
    start: number,
    first: Marker,
    depth: Depth,
    blocks: Block[]
  ): number {
    const items: Block[][] = [];
    const inside = { ...depth, lists: depth.lists + 1 };
    this.left -= 1;
    let at = start;
    let marker: Marker | null = first;
    while (marker && this.left > 0) {
      const { content, indent } = marker;
      const item = [lines[at].slice(content)];
      at += 1;
      let empty = 0;
      marker = null;
      for (; at < lines.length; at++) {
        const line = lines[at];
        if (this.isEmpty(line)) {
          empty += 1;
          continue;
        }
        const own = this.indentOf(line);
        // Two spaces are enough, also below "1. ".
        if (own < indent + 2) {
          const next = this.marker(line, depth);
          if (next && (next.from === null) === (first.from === null)) {
            // "---" is a line between two parts, and no point.
            if (!this.isRule(line)) marker = next;
            break;
          }
          if (empty > 0 || this.endsText(lines, at, depth)) break;
        }
        for (; empty > 0; empty--) item.push('');
        item.push(line.slice(Math.min(own, content)));
      }
      this.left -= 1;
      items.push(this.blocks(item, inside));
    }
    blocks.push({ is: 'list', from: first.from, items });
    return at;
  }

  // ----- Tables -----

  /** A line with a pipe, and below it one that says how many columns there are. */
  private isTable(line: string, below: string | undefined): boolean {
    if (below === undefined || !this.has(line, '|')) return false;
    let dashes = 0;
    for (const char of below) {
      this.steps += 1;
      if (char === '-') dashes += 1;
      else if (char !== '|' && char !== ':' && char !== ' ') return false;
    }
    if (dashes === 0 || !this.has(below, '|')) return false;
    const marks = this.cellsOf(below);
    return (
      marks.length < this.left &&
      marks.length === this.cellsOf(line).length &&
      marks.every((cell) => this.has(cell, '-'))
    );
  }

  private has(line: string, char: string): boolean {
    const at = line.indexOf(char);
    this.steps += at < 0 ? line.length : at;
    return at >= 0;
  }

  private cellsOf(line: string): string[] {
    const text = line.trim();
    const cells: string[] = [];
    let cell = '';
    let start = text[0] === '|' ? 1 : 0;
    for (let at = start; at < text.length; at++) {
      if (text[at] === '\\' && text[at + 1] === '|') {
        cell += text.slice(start, at);
        at += 1;
        start = at;
      } else if (text[at] === '|') {
        cells.push((cell + text.slice(start, at)).trim());
        cell = '';
        start = at + 1;
      }
    }
    this.steps += line.length;
    const rest = (cell + text.slice(start)).trim();
    if (rest !== '' || cells.length === 0) cells.push(rest);
    return cells;
  }

  private table(
    lines: readonly string[],
    from: number,
    blocks: Block[]
  ): number {
    const row = (cells: readonly string[]): Row => {
      this.left -= 1 + cells.length;
      return cells.map((cell) => this.inlines(cell));
    };
    this.left -= 1;
    const head = row(this.cellsOf(lines[from]));
    const rows: Row[] = [];
    let at = from + 2;
    for (; at < lines.length; at++) {
      if (this.isEmpty(lines[at]) || !this.has(lines[at], '|')) break;
      const cells = this.cellsOf(lines[at]);
      if (cells.length >= this.left) break;
      rows.push(row(cells));
    }
    blocks.push({ is: 'table', head, rows });
    return at;
  }

  // ----- A line -----

  /** The forms in a text, in one pass for the marks and one for the tree. */
  private inlines(text: string): Inline[] {
    return this.tree(this.marksOf(text), text);
  }

  private marksOf(text: string): Mark[] {
    const marks: Mark[] = [];
    const ends = this.codeEnds(text);
    /** The marks that are open, the inner one last: one of each kind at most. */
    let open: Mark[] = [];
    /** Where a label can have begun. */
    const labels: number[] = [];
    const add = (mark: Mark) => {
      marks.push(mark);
      return mark;
    };
    const runs = (char: string, from: number) => {
      let at = from;
      while (text[at] === char) at += 1;
      this.steps += at - from;
      return at - from;
    };
    for (let at = 0; at < text.length; ) {
      const char = text[at];
      this.steps += 1;
      if (char === '\\') {
        at += 2;
      } else if (char === '`') {
        const length = runs('`', at);
        const end = ends.get(at);
        if (end !== undefined)
          add({
            is: 'code',
            at,
            end: end + length,
            text: codeIn(text, at + length, end),
          });
        at = end === undefined ? at + length : end + length;
      } else if (char === '[') {
        labels.push(at);
        at += 1;
      } else if (char === ']') {
        const label = labels.pop();
        const end = label === undefined ? -1 : this.addressEnd(text, at + 1);
        if (end < 0) at += 1;
        else {
          // A picture is the characters that it is.
          if (text[label! - 1] !== '!') {
            add({ is: 'cut', at: label!, end: label! + 1 });
            const address = text.slice(at + 2, end);
            const isOwn = address === text.slice(label! + 1, at);
            add({
              is: 'said',
              at,
              end: end + 1,
              text: isOwn ? '' : ` (${address})`,
            });
          }
          at = end + 1;
        }
      } else if (char === '*' || char === '_') {
        const length = runs(char, at);
        const before = text[at - 1];
        const after = text[at + length];
        const end = at + length;
        const isForm =
          char === '*'
            ? length <= 3
            : length === 1 && isEdge(before) !== isEdge(after);
        if (isForm) {
          const isSingle = length === 1;
          const closes = !isBlank(before) && (!isSingle || isEdge(after));
          const opens = !isBlank(after) && (!isSingle || isEdge(before));
          const kinds: ('bold' | 'italic')[] =
            length === 1
              ? ['italic']
              : length === 2
                ? ['bold']
                : ['italic', 'bold'];
          let from = at;
          const closed = closes
            ? kinds.filter((kind) => open.some((one) => one.is === kind))
            : [];
          // The inner one ends first.
          for (const mark of open.toReversed()) {
            if (mark.is !== 'bold' && mark.is !== 'italic') continue;
            if (!closed.includes(mark.is) || !open.includes(mark)) continue;
            const wide = mark.is === 'bold' ? 2 : 1;
            mark.isPaired = true;
            add({ is: 'end', at: from, end: from + wide });
            from += wide;
            open = open.slice(0, open.indexOf(mark));
          }
          if (opens && closed.length === 0)
            for (const is of kinds) {
              const wide = is === 'bold' ? 2 : 1;
              // The one before never ends, so it is what it is.
              open = open.filter((one) => one.is !== is);
              open.push(
                add({ is, at: from, end: from + wide, isPaired: false })
              );
              from += wide;
            }
        }
        at = end;
      } else at += 1;
    }
    // A label begins before the marks in it, and is known after them.
    return marks.sort((a, b) => a.at - b.at);
  }

  /** For each run of code marks that is the start of a piece of code: where its end is. */
  private codeEnds(text: string): Map<number, number> {
    const all: { at: number; length: number }[] = [];
    for (let at = text.indexOf('`'); at >= 0; ) {
      let end = at;
      while (text[end] === '`') end += 1;
      all.push({ at, length: end - at });
      at = text.indexOf('`', end);
    }
    this.steps += text.length;
    const next = new Map<number, number>();
    const ends = new Map<number, number>();
    for (const { at, length } of all.toReversed()) {
      const end = next.get(length);
      if (end !== undefined) ends.set(at, end);
      next.set(length, at);
    }
    return ends;
  }

  /**
   * Where the address in brackets ends that begins here. -1: there is none. It looks no further than the next
   * label, so no character is looked at twice.
   */
  private addressEnd(text: string, from: number): number {
    if (text[from] !== '(') return -1;
    let depth = 0;
    for (let at = from; at < text.length; at++) {
      this.steps += 1;
      const char = text[at];
      if (char === '\n' || char === ']' || char === '[') return -1;
      if (char === '(') depth += 1;
      else if (char === ')' && --depth === 0) return at;
    }
    return -1;
  }

  private tree(marks: readonly Mark[], text: string): Inline[] {
    const root: Inline[] = [];
    const above: Inline[][] = [];
    let into = root;
    let said = '';
    let from = 0;
    const flush = () => {
      if (said !== '') into.push({ is: 'text', text: said });
      said = '';
    };
    for (const mark of marks) {
      this.steps += 1;
      if ((mark.is === 'bold' || mark.is === 'italic') && !mark.isPaired)
        continue;
      said += text.slice(from, mark.at);
      // Enough: what is open ends here, and the rest is as it was written.
      if (this.left <= 0 && mark.is !== 'end') {
        from = mark.at;
        flush();
        root.push({ is: 'text', text: text.slice(from) });
        return root;
      }
      from = mark.end;
      switch (mark.is) {
        case 'cut':
          break;
        case 'said':
          said += mark.text;
          break;
        case 'code':
          flush();
          this.left -= 1;
          into.push({ is: 'code', text: mark.text });
          break;
        case 'end':
          flush();
          into = above.pop()!;
          break;
        default: {
          flush();
          this.left -= 1;
          const inside: Inline[] = [];
          into.push({ is: mark.is, in: inside });
          above.push(into);
          into = inside;
        }
      }
    }
    said += text.slice(from);
    flush();
    return root;
  }
}

/** A place in a text that is not shown as it was written. */
type Mark = { at: number; end: number } & (
  | { is: 'bold' | 'italic'; isPaired: boolean }
  | { is: 'end' }
  | { is: 'code'; text: string }
  /** The bracket before a label. */
  | { is: 'cut' }
  /** The bracket after it, with the address. */
  | { is: 'said'; text: string }
);

/** One space on each side is there for a code mark that is in it. */
function codeIn(text: string, from: number, to: number): string {
  const code = text.slice(from, to);
  return code.startsWith(' ') && code.endsWith(' ') && code.trim() !== ''
    ? code.slice(1, -1)
    : code;
}
