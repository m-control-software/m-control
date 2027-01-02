import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as contracts from '@m-control/contracts';
import {
  Action,
  AgentSession,
  ApiError,
  CONTRACT_VERSION,
  CONVERSATION_LIMITS,
  ConversationEntry,
  ERROR_STATUS,
  ErrorCode,
  ROUTES,
  Scope,
  SharedSettings,
  SESSION_CONTENT,
  SETTING_DEFAULTS,
  STREAM,
  StreamMessage,
  StreamSnapshot,
  TOPICS,
} from '@m-control/contracts';
import { SAMPLES, session } from './samples.js';

const schemas = Object.entries<unknown>(contracts).filter(
  (entry): entry is [string, z.ZodType] => entry[1] instanceof z.ZodType
);

describe('the samples', () => {
  it('are there for every schema, valid ones and invalid ones', () => {
    expect(Object.keys(SAMPLES).sort()).toEqual(schemas.map(([n]) => n).sort());
    for (const [name, { valid, invalid }] of Object.entries(SAMPLES)) {
      expect(Object.keys(valid), name).not.toEqual([]);
      expect(Object.keys(invalid), name).not.toEqual([]);
    }
  });
});

describe.each(schemas)('%s', (name, schema) => {
  const { valid, invalid } = SAMPLES[name] ?? { valid: {}, invalid: {} };

  it.each(Object.entries(valid))('is valid: %s', (_, sample) => {
    expect(schema.safeParse(sample).error?.issues).toBeUndefined();
  });

  it.each(Object.entries(invalid))('is not valid: %s', (_, sample) => {
    expect(schema.safeParse(sample).success).toBe(false);
  });
});

describe('a session', () => {
  it('loses a field that is not in the contract', () => {
    const sent = { ...session, credential: 'x' };
    expect(AgentSession.parse(sent)).toEqual(session);
  });

  // Every field, on purpose. A new one has to be put on one side here, so that nobody
  // sends it to another machine only because nobody asked. When it is content, add it
  // to SESSION_CONTENT too.
  it('has a side for every field: its status, or its content', () => {
    const SIDES: Record<keyof AgentSession, 'status' | 'content'> = {
      hubId: 'status',
      id: 'status',
      agent: 'status',
      profile: 'content',
      surface: 'status',
      project: 'status',
      title: 'content',
      branch: 'content',
      status: 'status',
      statusSince: 'status',
      statusSource: 'status',
      verified: 'status',
      readAt: 'status',
      lastStatus: 'status',
      sensitivity: 'status',
    };
    expect(Object.keys(AgentSession.shape)).toEqual(Object.keys(SIDES));
    const content = Object.entries(SIDES).filter(([, s]) => s === 'content');
    expect(content.map(([field]) => field)).toEqual(SESSION_CONTENT);
  });

  it('can do without its content', () => {
    const hidden = Object.fromEntries(SESSION_CONTENT.map((k) => [k, null]));
    expect(AgentSession.parse({ ...session, ...hidden }).project).toBe(
      session.project
    );
  });
});

describe('an action', () => {
  const Rename = Action.extend({ name: z.string() });
  const idempotencyKey = session.id;

  it('adds its own fields to the key, and still refuses others', () => {
    const sent = { idempotencyKey, name: 'x' };
    expect(Rename.parse(sent)).toEqual(sent);
    expect(Rename.safeParse({ name: 'x' }).success).toBe(false);
    expect(Rename.safeParse({ ...sent, nmae: 'x' }).success).toBe(false);
  });
});

describe('an error', () => {
  it('has the HTTP status of its code', () => {
    expect(ERROR_STATUS).toEqual({
      INVALID_REQUEST: 400,
      NOT_SIGNED_IN: 401,
      NOT_ALLOWED: 403,
      NOT_FOUND: 404,
      IDEMPOTENCY_KEY_REUSED: 409,
      OUTCOME_UNKNOWN: 409,
      INTERNAL: 500,
    });
    expect(Object.keys(ERROR_STATUS)).toEqual(ErrorCode.options);
  });

  it('keeps nothing but its code and its message', () => {
    const error = { code: 'INTERNAL', message: 'x', stack: 'at …' };
    expect(ApiError.parse(error)).toEqual({ code: 'INTERNAL', message: 'x' });
  });
});

/**
 * The full lists, on purpose: who may call a route, or read a topic, changes only
 * together with a line here. It also sees what the compiler does not, such as a cast.
 */
describe('the declared scopes', () => {
  it('of the routes', () => {
    const list = Object.values(ROUTES).map(
      (r) => `${r.method} ${r.path}: ${r.scope}`
    );
    // A third public route is a decision of its own: everybody on this machine gets it.
    expect(list).toEqual([
      'GET /api/health: public',
      'POST /api/sign-in: public',
      'POST /api/settings: admin',
      'GET /api/session-conversation: content',
      'POST /api/session-window: control',
      'POST /api/session-folder: control',
      'POST /api/hook-event: ingest',
    ]);
  });

  it('of the topics', () => {
    const list = Object.entries(TOPICS).map(([name, t]) => [name, t.scope]);
    expect(Object.fromEntries(list)).toEqual({
      sessions: 'status',
      devices: 'admin',
      settings: 'status',
    });
    for (const [, scope] of list) expect(Scope.options).toContain(scope);
  });
});

describe('the stream', () => {
  it('has a place in the snapshot for every topic', () => {
    expect(Object.keys(StreamSnapshot.shape)).toEqual([
      'type',
      'cursor',
      ...Object.keys(TOPICS),
    ]);
  });

  it('gives each kind of message as it is, without what nobody knows', () => {
    const { valid } = SAMPLES.StreamMessage;
    for (const [name, sample] of Object.entries(valid)) {
      const sent = { ...(sample as object), digest: 'x' };
      expect(StreamMessage.parse(sent), name).toEqual(sample);
    }
  });

  it('is closed with a code for each thing that a client can do about it', () => {
    expect(STREAM.path).toBe('/api/stream');
    const { INVALID_REQUEST, NOT_SIGNED_IN, NOT_ALLOWED, ...others } =
      STREAM.closeCodes;
    // One rule and not two: the HTTP status of the same error, plus 4000.
    expect({ INVALID_REQUEST, NOT_SIGNED_IN, NOT_ALLOWED }).toEqual({
      INVALID_REQUEST: 4000 + ERROR_STATUS.INVALID_REQUEST,
      NOT_SIGNED_IN: 4000 + ERROR_STATUS.NOT_SIGNED_IN,
      NOT_ALLOWED: 4000 + ERROR_STATUS.NOT_ALLOWED,
    });
    expect(others).toEqual({ STOPPED: 1001, TOO_LARGE: 1009, TOO_MANY: 1013 });
  });
});

describe('a conversation', () => {
  // The shapes cannot say how long a text is. Whoever makes an entry keeps to these.
  it('has its limits in a table, for whoever makes one and whoever shows it', () => {
    expect(CONVERSATION_LIMITS).toEqual({
      entries: 200,
      answer: 1_048_576,
      said: 524_288,
      whole: 65_536,
      about: 300,
      tool: 80,
      questions: 10,
      choices: 10,
      question: 4_000,
      heading: 200,
      label: 500,
      description: 2_000,
    });
  });

  it('loses what an entry does not have, such as the input of a tool', () => {
    const { valid } = SAMPLES.ConversationEntry;
    for (const [name, sample] of Object.entries(valid)) {
      const sent = { ...(sample as object), input: 'x', thinking: 'x' };
      expect(ConversationEntry.parse(sent), name).toEqual(sample);
    }
  });
});

describe('the settings', () => {
  it('begin with the two limits of the design, which are valid', () => {
    expect(SETTING_DEFAULTS).toEqual({ alertMin: 10, takeoverMin: 30 });
    const { hubId } = session;
    expect(SharedSettings.parse({ hubId, ...SETTING_DEFAULTS })).toEqual({
      hubId,
      alertMin: 10,
      takeoverMin: 30,
    });
  });
});

describe('the version', () => {
  it('is a whole number from 1', () => {
    expect(Number.isInteger(CONTRACT_VERSION)).toBe(true);
    expect(CONTRACT_VERSION).toBeGreaterThanOrEqual(1);
  });
});
