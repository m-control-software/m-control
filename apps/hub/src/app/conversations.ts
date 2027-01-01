import { Refused } from './refused';

/** One message for everybody who does not get a conversation: another one would say what is there. */
export const noSuchSession = () =>
  new Refused('NOT_FOUND', 'There is no such session. Load the list again.');
