import type {
  ConversationCall,
  ConversationEntry,
  ConversationNote,
  ConversationQuestion,
  ConversationResult,
  ConversationSaid,
} from '@m-control/contracts';

/** Entries of a conversation for the tests of the page. Each one is a minute after the one before. */
export function entriesFrom(start = '2026-12-30T12:51:00.000Z') {
  let n = 0;
  const entry = () => ({
    id: `e${++n}`,
    at: new Date(Date.parse(start) + n * 60_000).toISOString(),
  });
  const said = (by: 'user' | 'agent', text: string, more = {}) =>
    ({
      kind: 'said',
      ...entry(),
      by,
      text,
      cut: 0,
      failed: false,
      ...more,
    }) satisfies ConversationSaid;
  const call = (
    does: ConversationCall['does'],
    about: string | null,
    more: Partial<ConversationCall> = {}
  ): ConversationCall => ({
    kind: 'call',
    ...entry(),
    does,
    tool: 'Tool',
    about,
    whole: null,
    cut: 0,
    questions: [],
    ...more,
  });
  const ended = (
    { id: of }: ConversationCall,
    outcome: ConversationResult['outcome'] = 'ok'
  ): ConversationResult => ({ kind: 'result', ...entry(), of, outcome });
  return {
    said,
    call,
    ended,
    prompt: (text = 'Move the build to workspaces, keep the scripts.') =>
      said('user', text),
    answer: (text: string) => said('agent', text),
    note: (is: ConversationNote['is']): ConversationNote => ({
      kind: 'note',
      ...entry(),
      is,
    }),
    run: (command: string) =>
      call('run', command.split('\n')[0], { tool: 'Bash', whole: command }),
    ask: (...questions: ConversationQuestion[]) =>
      call('ask', questions[0]?.text ?? null, { questions }),
    /** A call and its result. */
    did(
      does: ConversationCall['does'],
      about: string | null,
      outcome: ConversationResult['outcome'] = 'ok',
      more: Partial<ConversationCall> = {}
    ): ConversationEntry[] {
      const one = call(does, about, more);
      return [one, ended(one, outcome)];
    },
  };
}
