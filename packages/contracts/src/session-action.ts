import { z } from 'zod';
import { Action } from './action.js';
import { Id } from './values.js';

/**
 * What a page can have the hub start on its computer: the window of a session in front, and its folder in
 * the file manager. It names a session and nothing else: no path, no command and no program.
 */
export const SessionAction = Action.extend({ session: Id }).describe(
  'Which session it is about. The hub finds the window or the folder by itself, and never tells it.'
);
export type SessionAction = z.infer<typeof SessionAction>;

/** Every word is an answer, with the status 200. Only who may not do it gets an error. */
export const SessionActed = z
  .object({
    hubId: Id,
    id: Id,
    outcome: z
      .enum([
        'shown',
        'behind',
        'asked',
        'not-found',
        'no-folder',
        'not-local',
        'ended',
        'not-here',
        'demo',
        'busy',
        'late',
        'failed',
      ])
      .describe(
        '"shown": the system says that this very window has the focus now. "behind": another one has it. "asked": nobody could tell. "not-found": no window belongs to the session, as far as the hub can tell. "no-folder": its folder is not known, or is no folder that is there. "not-local": it is not on a fixed disk of this computer. "ended": the session has ended. "not-here": this hub cannot do it on this system. "demo": a demo starts nothing. "busy": another one of these runs right now. "late": no answer came in time, so it was given up, and the window may have come all the same. "failed": it could not be asked, or its answer was none.'
      ),
    program: z
      .enum([
        'windows-terminal',
        'vscode',
        'desktop',
        'console',
        'other',
        'file-manager',
      ])
      .nullable()
      .describe(
        'Whose window it is. "other": a program that is not in this list. null: none was found.'
      ),
  })
  .describe(
    'What came of an action for a session. It has no path, no title and no name of a program of its own.'
  );
export type SessionActed = z.infer<typeof SessionActed>;
