import { EIGHT } from './readings';

// Lines of a log as Claude Code 2.1.358 writes them, with made-up texts. The fields are those that were seen
// on Linux with a made-up service, see the design of B-211.

export const FOLDER = '/work/tidepool';
export const TIME = new Date(EIGHT).toISOString();

type More = Record<string, unknown>;

const around = (type: string, more: More): string =>
  JSON.stringify({
    parentUuid: null,
    isSidechain: false,
    type,
    timestamp: TIME,
    cwd: FOLDER,
    ...more,
  });

/** One part of an answer, as Claude Code writes each of them into a line of its own. */
export const ofAgent = (part: unknown, more: More = {}) =>
  around('assistant', {
    message: { role: 'assistant', id: 'msg_1', content: [part] },
    ...more,
  });

export const text = (words: string) => ({ type: 'text', text: words });
export const says = (words: string, more: More = {}) =>
  ofAgent(text(words), more);

export const calls = (
  name: unknown,
  input: unknown,
  id: unknown = 'toolu_1',
  more: More = {}
) => ofAgent({ type: 'tool_use', id, name, input }, more);

export const ofUser = (content: unknown, more: More = {}) =>
  around('user', { message: { role: 'user', content }, ...more });

/** A prompt that somebody typed. */
export const prompt = (content: unknown, more: More = {}) =>
  ofUser(content, {
    origin: { kind: 'human' },
    promptSource: 'typed',
    ...more,
  });

export const gave = (
  of: unknown = 'toolu_1',
  part: More = { is_error: false },
  more: More = {}
) =>
  ofUser(
    [{ type: 'tool_result', tool_use_id: of, content: 'done', ...part }],
    more
  );

export const added = (attachment: unknown, more: More = {}) =>
  around('attachment', { attachment, ...more });
