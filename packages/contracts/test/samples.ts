/**
 * Valid and invalid data for every schema that the package exports, under the name
 * of the export. shapes.test.ts checks each sample with zod and with the generated
 * JSON Schema, and fails for a schema that has none.
 */

export interface Samples {
  valid: Record<string, unknown>;
  invalid: Record<string, unknown>;
}

const HUB = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
const ID = '9b2d7f34-0c1e-4f7a-8a55-1f2e3d4c5b6a';
const TIME = '2026-12-28T10:00:00.000Z';
const CURSOR = 'kX3v.41';

const without = (value: object, key: string) =>
  Object.fromEntries(Object.entries(value).filter(([k]) => k !== key));

/** The same value once for each of its keys, without that key. */
const eachMissing = (value: object) =>
  Object.fromEntries(
    Object.keys(value).map((key) => [`without ${key}`, without(value, key)])
  );

/** Values that are of none of the types here. */
const NOT_AN_OBJECT = { 'a text': 'x', 'a list': [], null: null };

export const session = {
  hubId: HUB,
  id: ID,
  agent: 'claude',
  profile: 'work',
  surface: 'terminal',
  project: 'tidepool',
  title: 'Fix the flaky sync test',
  branch: 'main',
  status: 'working',
  statusSince: TIME,
  statusSource: 'registry',
  verified: true,
  readAt: TIME,
  lastStatus: null,
  sensitivity: 'local-only',
};

const start = {
  type: 'start',
  contractVersion: 1,
  hubId: HUB,
  startedAt: TIME,
  demo: false,
  resumed: false,
  notices: [],
};
const device = {
  hubId: HUB,
  id: ID,
  place: 'this-machine',
  scopes: ['status', 'content'],
};
const knownDevice = { ...device, client: 'browser', createdAt: TIME };
const settings = { hubId: HUB, alertMin: 10, takeoverMin: 30 };
const hello = { type: 'hello', credential: 'x', cursor: CURSOR };
const snapshot = {
  type: 'snapshot',
  cursor: CURSOR,
  sessions: [session],
  devices: [knownDevice],
  settings,
};
const changed = {
  type: 'changed',
  topic: 'sessions',
  cursor: CURSOR,
  entity: session,
};
const deviceChanged = {
  type: 'changed',
  topic: 'devices',
  cursor: CURSOR,
  entity: knownDevice,
};
const settingsChanged = {
  type: 'changed',
  topic: 'settings',
  cursor: CURSOR,
  entity: settings,
};
const gone = {
  type: 'gone',
  topic: 'sessions',
  cursor: CURSOR,
  hubId: HUB,
  id: ID,
};
const deviceGone = { ...gone, topic: 'devices' };
const signedIn = { credential: 'x', device };
const health = { status: 'ok', contractVersion: 1 };
const error = {
  code: 'NOT_FOUND',
  message: 'No such session. Load the list again.',
};

/** Each value of a closed list is valid, and another one is not. */
const closedList = (values: string[], unknown: string): Samples => ({
  valid: Object.fromEntries(values.map((v) => [v, v])),
  invalid: {
    'an unknown value': unknown,
    'another case':
      values[0] === values[0].toUpperCase()
        ? values[0].toLowerCase()
        : values[0].toUpperCase(),
    'no text': 1,
    null: null,
    empty: '',
  },
});

export const SAMPLES: Record<string, Samples> = {
  Id: {
    valid: {
      'version 4': HUB,
      'version 7': '019b6465-3c00-7d2e-8f10-a1b2c3d4e5f6',
    },
    invalid: {
      'a path': '/home/x/project',
      'a process id': '4711',
      'a number': 4711,
      empty: '',
      'something around it': ` ${ID}`,
      'a line after it': `${ID}\n`,
    },
  },
  Time: {
    valid: { milliseconds: TIME, seconds: '2026-12-28T10:00:00Z' },
    invalid: {
      'without a time zone': '2026-12-28T10:00:00',
      'with an offset': '2026-12-28T10:00:00+01:00',
      'a day that does not exist': '2026-02-30T10:00:00Z',
      'only a day': '2026-12-28',
      'a number': 1798452000000,
    },
  },
  Scope: closedList(
    ['status', 'content', 'approve', 'control', 'admin', 'ingest'],
    'public'
  ),
  Device: {
    valid: {
      'on this machine': device,
      elsewhere: { ...device, place: 'elsewhere' },
      'without a scope': { ...device, scopes: [] },
      'with a field more': { ...device, name: 'x' },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(device),
      'at an unknown place': { ...device, place: 'loopback' },
      'with null as its place': { ...device, place: null },
      'with the scope public': { ...device, scopes: ['public'] },
      'with one scope as a text': { ...device, scopes: 'status' },
    },
  },
  KnownDevice: {
    valid: {
      'a browser': knownDevice,
      'the command line': { ...knownDevice, client: 'cli' },
      'something else': { ...knownDevice, client: 'other' },
      'added at an unknown time': { ...knownDevice, createdAt: null },
      'with a field more': { ...knownDevice, digest: 'x' },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(knownDevice),
      'with an unknown client': { ...knownDevice, client: 'fridge' },
      'with null as its client': { ...knownDevice, client: null },
      'with a day as its time': { ...knownDevice, createdAt: '2026-12-28' },
      'at an unknown place': { ...knownDevice, place: 'orbit' },
    },
  },
  SessionStatus: closedList(
    [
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
    ],
    'sleeping'
  ),
  AgentSession: {
    valid: {
      complete: session,
      'with nothing known': {
        ...session,
        profile: null,
        surface: null,
        project: null,
        title: null,
        branch: null,
        status: 'unknown',
        statusSince: null,
      },
      'inferred from a log': {
        ...session,
        statusSource: 'log',
        verified: false,
      },
      'last seen working': {
        ...session,
        status: 'stale',
        lastStatus: 'working',
      },
      'stale, and never known': { ...session, status: 'stale' },
      ended: { ...session, status: 'ended' },
      'with a field more': { ...session, cwd: '/x' },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(session),
      'with an unknown status': { ...session, status: 'sleeping' },
      'with null as its status': { ...session, status: null },
      'with null as its sensitivity': { ...session, sensitivity: null },
      'with an unknown sensitivity': { ...session, sensitivity: 'none' },
      'with null in verified': { ...session, verified: null },
      'with a text in verified': { ...session, verified: 'true' },
      'with null in readAt': { ...session, readAt: null },
      'with a time without a time zone': {
        ...session,
        readAt: '2026-12-28T10:00:00',
      },
      'with an empty title': { ...session, title: '' },
      'with an empty profile': { ...session, profile: '' },
      'with an unknown agent': { ...session, agent: 'x' },
      'with a path as its id': { ...session, id: '/x' },
      ...Object.fromEntries(
        ['stale', 'unknown', 'ended'].map((last) => [
          `last seen ${last}`,
          { ...session, status: 'stale', lastStatus: last },
        ])
      ),
    },
  },
  Cursor: {
    valid: { 'any text': CURSOR },
    invalid: { empty: '', 'a number': 41, null: null },
  },
  StreamHello: {
    valid: {
      'with a cursor': hello,
      'without one': { ...hello, cursor: null },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(hello),
      'with an empty credential': { ...hello, credential: '' },
      'with an empty cursor': { ...hello, cursor: '' },
      'with a number as its cursor': { ...hello, cursor: 41 },
      'with a field that it does not know': { ...hello, resume: true },
      'of another type': { ...hello, type: 'start' },
    },
  },
  StreamStart: {
    valid: {
      new: start,
      resumed: { ...start, resumed: true },
      'of a demo': { ...start, demo: true },
      'with every notice': {
        ...start,
        notices: [
          { kind: 'store-replaced' },
          { kind: 'devices-lost' },
          { kind: 'devices-not-opened', more: 1 },
          { kind: 'config-not-used' },
        ],
      },
      'of a later version': { ...start, contractVersion: 7, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(start),
      'with version 0': { ...start, contractVersion: 0 },
      'with version 1.5': { ...start, contractVersion: 1.5 },
      'with the version as a text': { ...start, contractVersion: '1' },
      'with a day as the time of its start': {
        ...start,
        startedAt: '2026-12-28',
      },
      'with a notice of another kind': {
        ...start,
        notices: [{ kind: 'disk-full' }],
      },
    },
  },
  Notice: {
    valid: {
      'of a kind': { kind: 'store-replaced' },
      'with a field more': { kind: 'store-replaced', more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      'without a kind': {},
      'of another kind': { kind: 'disk-full' },
    },
  },
  StreamSnapshot: {
    valid: {
      'with a session and a device': snapshot,
      'with none': { ...snapshot, sessions: [], devices: [] },
      'for a client that may not read the settings': {
        ...snapshot,
        settings: null,
      },
      'with a field more': { ...snapshot, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(snapshot),
      'with half a session': { ...snapshot, sessions: [{ id: ID }] },
      'with half a device': { ...snapshot, devices: [device] },
      'with one limit': {
        ...snapshot,
        settings: without(settings, 'alertMin'),
      },
    },
  },
  SessionChanged: {
    valid: {
      'with the whole session': changed,
      'when it ends': { ...changed, entity: { ...session, status: 'ended' } },
      'with a field more': { ...changed, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(changed),
      'with only what changed': {
        ...changed,
        entity: { id: ID, status: 'idle' },
      },
      'on an unknown topic': { ...changed, topic: 'x' },
    },
  },
  DeviceChanged: {
    valid: {
      'with the whole device': deviceChanged,
      'with a field more': { ...deviceChanged, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(deviceChanged),
      'with a session': { ...deviceChanged, entity: session },
      'on another topic': { ...deviceChanged, topic: 'sessions' },
    },
  },
  SettingsChanged: {
    valid: {
      'with both limits': settingsChanged,
      'with a field more': { ...settingsChanged, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(settingsChanged),
      'with only what changed': {
        ...settingsChanged,
        entity: { hubId: HUB, alertMin: 15 },
      },
      'on another topic': { ...settingsChanged, topic: 'devices' },
    },
  },
  SessionGone: {
    valid: { complete: gone, 'with a field more': { ...gone, more: 1 } },
    invalid: { ...NOT_AN_OBJECT, ...eachMissing(gone) },
  },
  DeviceGone: {
    valid: {
      complete: deviceGone,
      'with a field more': { ...deviceGone, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(deviceGone),
      'on another topic': { ...deviceGone, topic: 'sessions' },
    },
  },
  StreamMessage: {
    valid: {
      start,
      snapshot,
      changed,
      deviceChanged,
      settingsChanged,
      gone,
      deviceGone,
    },
    invalid: {
      ...NOT_AN_OBJECT,
      'of a client': hello,
      'changed on an unknown topic': { ...changed, topic: 'x' },
      'changed without a topic': without(changed, 'topic'),
      'on one topic with the entity of another': {
        ...changed,
        topic: 'devices',
      },
      'gone on an unknown topic': { ...gone, topic: 'x' },
      'settings that are gone': { ...gone, topic: 'settings' },
      'gone without a topic': without(gone, 'topic'),
      'of an unknown type': { ...gone, type: 'x' },
      'without a type': without(gone, 'type'),
      'of one type with the fields of another': { ...start, type: 'gone' },
    },
  },
  SharedSettings: {
    valid: {
      'as at first': settings,
      'at their lowest': { ...settings, alertMin: 1, takeoverMin: 2 },
      'at their highest': { ...settings, alertMin: 1439, takeoverMin: 1440 },
      'with a field more': { ...settings, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(settings),
      'with half a minute': { ...settings, alertMin: 7.5 },
      'with an alert limit of 0': { ...settings, alertMin: 0 },
      'with an alert limit of a day': { ...settings, alertMin: 1440 },
      'with a takeover limit of 1': { ...settings, takeoverMin: 1 },
      'with a takeover limit above a day': { ...settings, takeoverMin: 1441 },
      'with a text': { ...settings, takeoverMin: '30' },
      'with a limit that is not known': { ...settings, alertMin: null },
    },
  },
  SettingsChange: {
    valid: {
      'of one limit': { idempotencyKey: ID, alertMin: 15 },
      'of the other one': { idempotencyKey: ID, takeoverMin: 45 },
      'of both': { idempotencyKey: ID, alertMin: 15, takeoverMin: 45 },
      'of none': { idempotencyKey: ID },
      // Only the hub knows the other limit, so only the hub can say no.
      'that crosses': { idempotencyKey: ID, alertMin: 45, takeoverMin: 15 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      'without its key': { alertMin: 15 },
      'with a setting that it does not know': { idempotencyKey: ID, quiet: 1 },
      'with a hub': { idempotencyKey: ID, hubId: HUB },
      'with null for a limit': { idempotencyKey: ID, alertMin: null },
      'with half a minute': { idempotencyKey: ID, alertMin: 7.5 },
      'with an alert limit of 0': { idempotencyKey: ID, alertMin: 0 },
      'with a takeover limit above a day': {
        idempotencyKey: ID,
        takeoverMin: 1441,
      },
    },
  },
  Action: {
    valid: { 'with its key': { idempotencyKey: ID } },
    invalid: {
      ...NOT_AN_OBJECT,
      'without its key': {},
      'with a key that is no UUID': { idempotencyKey: '1' },
      'with a field that it does not know': { idempotencyKey: ID, x: 1 },
    },
  },
  ErrorCode: closedList(
    [
      'INVALID_REQUEST',
      'NOT_SIGNED_IN',
      'NOT_ALLOWED',
      'NOT_FOUND',
      'IDEMPOTENCY_KEY_REUSED',
      'OUTCOME_UNKNOWN',
      'INTERNAL',
    ],
    'OOPS'
  ),
  ApiError: {
    valid: { complete: error, 'with a field more': { ...error, more: 1 } },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(error),
      'with an unknown code': { ...error, code: 'OOPS' },
      'with an empty message': { ...error, message: '' },
    },
  },
  SignIn: {
    valid: { 'with a code': { code: 'x' } },
    invalid: {
      ...NOT_AN_OBJECT,
      'without a code': {},
      'with an empty code': { code: '' },
      'with a number as its code': { code: 1 },
      'with an idempotency key': { code: 'x', idempotencyKey: ID },
    },
  },
  SignedIn: {
    valid: {
      complete: signedIn,
      'with a field more': { ...signedIn, more: 1 },
    },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(signedIn),
      'with an empty credential': { ...signedIn, credential: '' },
      'with half a device': { ...signedIn, device: { id: ID } },
    },
  },
  Health: {
    valid: { ok: health, 'of a later version': { ...health, more: 1 } },
    invalid: {
      ...NOT_AN_OBJECT,
      ...eachMissing(health),
      'that is not ok': { ...health, status: 'down' },
    },
  },
};
