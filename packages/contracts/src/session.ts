import { z } from 'zod';
import { Id, Time } from './values.js';

/** What each one looks like is in packages/tokens (`STATUSES`). */
export const SessionStatus = z.enum([
  'starting',
  'working',
  'awaiting-permission',
  'awaiting-input',
  'idle',
  'done',
  'failed',
  'stale',
  'ended',
  'unknown',
]);
export type SessionStatus = z.infer<typeof SessionStatus>;

const Name = z.string().min(1);

/**
 * The core of a session: what its tile shows, and what decides who may see it.
 *
 * No field is optional and none has a default. A field that somebody forgot is an
 * error, and never looks like "nothing to say" or like a harmless value.
 */
export const AgentSession = z
  .object({
    hubId: Id,
    id: Id,
    agent: z.enum(['claude', 'copilot', 'grok-build', 'codex']),
    profile: Name.nullable().describe(
      'The word of the user for the config folder that the session belongs to, such as "work". null: it has none, or it is not shown to this client.'
    ),
    surface: z
      .enum(['terminal', 'vscode', 'desktop'])
      .nullable()
      .describe('Where it runs, so where to answer. null: not known.'),
    project: Name.nullable().describe('null: not known. It is never hidden.'),
    title: Name.nullable().describe(
      'null: not known, or not shown to this client.'
    ),
    branch: Name.nullable().describe(
      'null: not known, or not shown to this client.'
    ),
    status: SessionStatus,
    statusSince: Time.nullable().describe(
      'Since when it has this status; with "stale", since the last good reading. null: not known.'
    ),
    statusSource: z
      .enum(['registry', 'hooks', 'log'])
      .describe('What the status was read from.'),
    verified: z
      .boolean()
      .describe(
        'false: the status was inferred, so say "probably". With "stale" it is about lastStatus.'
      ),
    readAt: Time.describe(
      'When the session was last read. Never later than the real reading.'
    ),
    lastStatus: SessionStatus.exclude(['stale', 'unknown', 'ended'])
      .nullable()
      .describe(
        'With "stale": the status of the last good reading. null: none was known.'
      ),
    sensitivity: z
      .enum(['local-only', 'status-only', 'full'])
      .describe(
        'What may leave the machine: nothing, all but profile, title and branch, or everything.'
      ),
  })
  .describe('One session of an agent. Every field is always present.');
export type AgentSession = z.infer<typeof AgentSession>;

/**
 * The content of a session. A device gets it only with the scope `content`, and
 * another machine only when the session is `full`. Everyone else gets null here.
 */
export const SESSION_CONTENT = [
  'profile',
  'title',
  'branch',
] as const satisfies readonly (keyof AgentSession)[];
