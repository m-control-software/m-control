import { describe, expect, it } from 'vitest';
import { counts, type LastMessage, lastMessageIn } from '../src/claude-log';
import { EIGHT } from './readings';
import { lineOf, MARK, Recording } from './recording';

/** The end of a log of Claude Code, as the one thing that is taken from it. */

const at = (ms: number) => new Date(EIGHT + ms).toISOString();
const line = (ms: number, change: Record<string, unknown> = {}) => ({
  type: 'assistant',
  timestamp: at(ms),
  isSidechain: false,
  ...change,
});
const answer = (ms: number, change: Record<string, unknown> = {}) =>
  line(ms, { message: { stop_reason: 'end_turn' }, ...change });
const prompt = (ms: number, change: Record<string, unknown> = {}) =>
  line(ms, { type: 'user', message: { role: 'user' }, ...change });
const call = (ms: number) => line(ms, { message: { stop_reason: 'tool_use' } });

const logOf = (...lines: unknown[]) =>
  lines
    .map((l) => `${typeof l === 'string' ? l : JSON.stringify(l)}\n`)
    .join('');
const last = (...lines: unknown[]) => lastMessageIn(logOf(...lines), true);
const is = (word: LastMessage['is'], ms: number) => ({
  is: word,
  at: EIGHT + ms,
});

describe('the end of a log', () => {
  it('says how the last turn ended', () => {
    expect(last(prompt(1), answer(2))).toEqual(is('finished', 2));
    expect(last(answer(1), prompt(2))).toEqual(is('open', 2));
    expect(last(prompt(1), call(2))).toEqual(is('called', 2));
    expect(last(prompt(1), answer(2, { isApiErrorMessage: true }))).toEqual(
      is('failed', 2)
    );
  });

  it('has nothing of a text that is in every other value and in every key', () => {
    const everywhere = {
      [MARK]: MARK,
      __proto__x: { [MARK]: [MARK] },
      credential: MARK,
      uuid: MARK,
      isMeta: MARK,
      isSidechain: MARK,
      isApiErrorMessage: MARK,
      message: {
        [MARK]: MARK,
        stop_reason: MARK,
        content: [{ type: 'text', text: MARK }],
      },
    };
    expect(last(prompt(1), { ...line(2), ...everywhere })).toEqual(
      is('open', 2)
    );
    const noTime = { ...everywhere, type: MARK, timestamp: MARK };
    expect(last(noTime, { ...noTime, type: 'user' })).toBeNull();
  });

  it.each([
    ['cut at its length', { stop_reason: 'max_tokens' }],
    ['a sequence', { stop_reason: 'stop_sequence' }],
    ['no reason', {}],
    ['another kind of reason', { stop_reason: ['end_turn'] }],
    ['a word that every object has', { stop_reason: 'constructor' }],
    ['no message', undefined],
    ['a text', 'end_turn'],
    ['null', null],
  ])('knows no more than that it ended: %s', (_what, message) => {
    expect(last(line(2, { message }))).toEqual(is('open', 2));
  });

  it('takes an error for one, whatever else the line says', () => {
    for (const stop_reason of ['end_turn', 'tool_use', 'stop_sequence'])
      expect(
        last(line(2, { isApiErrorMessage: true, message: { stop_reason } }))
      ).toEqual(is('failed', 2));
    // The user has no errors, and no end of a turn.
    const message = { stop_reason: 'end_turn' };
    expect(last(prompt(2, { isApiErrorMessage: true, message }))).toEqual(
      is('open', 2)
    );
  });

  it.each([
    ['of a helper', { isSidechain: true }],
    ['a note of Claude Code', { isMeta: true }],
    ['without a time', { timestamp: undefined }],
    ['with a time that is a number', { timestamp: EIGHT + 9 }],
    ['with a time that is none', { timestamp: 'zebra' }],
    ['before 2000', { timestamp: '1999-12-31T23:59:59.999Z' }],
    ['after 2099', { timestamp: '2100-01-01T00:00:00.000Z' }],
    ['of another kind', { type: 'system' }],
    ['without a kind', { type: undefined }],
  ])('leaves out a line %s', (_what, change) => {
    expect(last(prompt(1), answer(9, change))).toEqual(is('open', 1));
    expect(last(answer(9, change))).toBeNull();
  });

  it('goes by the time, and by the place only when two have one time', () => {
    expect(last(answer(5), prompt(3))).toEqual(is('finished', 5));
    expect(last(prompt(5), answer(5))).toEqual(is('finished', 5));
    expect(last(answer(5), prompt(5))).toEqual(is('open', 5));
  });

  it.each([
    ['half of one', `{"type":"assistant","token":"${MARK}`],
    ['a list', '[1]'],
    ['a number', '7'],
    ['null', 'null'],
    ['nothing', ''],
  ])('skips a line that is %s', (_what, odd) => {
    expect(last(prompt(1), answer(2), odd)).toEqual(is('finished', 2));
    expect(last(odd)).toBeNull();
  });

  it('leaves out its last line until that has its end', () => {
    const text = logOf(prompt(1), answer(2));
    expect(lastMessageIn(text.slice(0, -1), true)).toEqual(is('open', 1));
    expect(lastMessageIn(JSON.stringify(answer(2)), true)).toBeNull();
    expect(lastMessageIn('', true)).toBeNull();
  });

  it('leaves out its first line, unless it is the first of the file', () => {
    const text = logOf(answer(2));
    expect(lastMessageIn(text, true)).toEqual(is('finished', 2));
    expect(lastMessageIn(text, false)).toBeNull();
    expect(lastMessageIn(`x${logOf(answer(9), answer(2))}`, false)).toEqual(
      is('finished', 2)
    );
  });
});

describe('a last message', () => {
  const message: LastMessage = { is: 'finished', at: EIGHT + 5 };

  it('counts only after every time that is known', () => {
    expect(counts(message, [])).toBe(true);
    expect(counts(message, [null, null])).toBe(true);
    expect(counts(message, [at(4), null, at(1), at(4)])).toBe(true);
    for (const place of [0, 1, 2, 3]) {
      const times = [at(4), at(4), at(4), at(4)];
      times[place] = at(5);
      expect(counts(message, times)).toBe(false);
      times[place] = at(6);
      expect(counts(message, times)).toBe(false);
    }
  });
});

/** The table of decision 1, on what Claude Code wrote. The number is the line of the recording. */
describe('the recorded ends of a turn', () => {
  const terminal = new Recording('claude-code-sessions-windows-terminal');
  const apps = new Recording('claude-code-sessions-windows-apps');
  /** The log of that line, as it was after it. */
  const logAt = (of: Recording, number: number) => {
    const { log } = of.lines[number - 1];
    return of.lines
      .slice(0, number)
      .filter((l) => l.log === log)
      .flatMap((l) => l.lines!.map(lineOf));
  };
  const ends = (of: Recording, number: number) =>
    last(...logAt(of, number))?.is;

  it.each([27, 62, 104, 126, 137, 145, 159, 181, 203])(
    'by itself, in a terminal: %i',
    (number) => expect(ends(terminal, number)).toBe('finished')
  );
  it.each([44, 81])('by itself, in an app: %i', (number) => {
    expect(ends(apps, number)).toBe('finished');
    expect(logAt(apps, number).join()).not.toContain('turn_duration');
  });
  it.each([
    ['Esc while the answer came', 37],
    ['Esc before the first word', 44],
    ['"No" at a permission', 75],
    ['Esc at a permission', 88],
    ['a new chat', 212],
  ])('%s', (_what, number) => {
    expect(ends(terminal, number)).toBe('open');
  });
  it('an error of the service', () => {
    expect(ends(terminal, 240)).toBe('open');
    expect(ends(terminal, 241)).toBe('failed');
  });
  it('a helper works', () => {
    // Its own log ended by itself: every line there is of a helper.
    expect(last(...logAt(terminal, 156))).toBeNull();
    expect(ends(terminal, 153)).toBe('open');
  });
});
