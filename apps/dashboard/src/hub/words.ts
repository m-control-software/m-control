import type { SignInState } from './visit';

/** What the page says: how things are, and what to do, with the command for it. */
export interface Words {
  is: string;
  todo?: [before: string, command: string, after: string];
}

const SIGN_IN: Words['todo'] = ['Run ', 'mctl hub open', ' in a terminal.'];

const dayOf = (since: string) => {
  const day = new Date(since);
  const isThisYear = day.getFullYear() === new Date().getFullYear();
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(isThisYear ? {} : { year: 'numeric' }),
  }).format(day);
};

export function wordsFor(state: SignInState): Words {
  switch (state.is) {
    case 'signed-in':
      return {
        // A time that somebody has changed in the storage is no reason to say nothing.
        is: Number.isNaN(Date.parse(state.since))
          ? 'This browser is signed in.'
          : `This browser is signed in since ${dayOf(state.since)}.`,
      };
    case 'not-signed-in':
      return {
        is: state.wasBefore
          ? 'Not signed in. This browser was signed in before, but the hub does not know it now.'
          : 'Not signed in.',
        todo: SIGN_IN,
      };
    case 'code-refused':
      return {
        is: 'That code is used up or older than a minute.',
        todo: ['Run ', 'mctl hub open', ' again.'],
      };
    case 'sign-in-failed':
      return {
        is: 'The hub could not sign this browser in.',
        todo: ['', 'mctl hub status', ' says why.'],
      };
    case 'no-answer':
      return {
        is: 'The hub does not answer.',
        todo: ['Start it: ', 'mctl hub start', ''],
      };
  }
}
