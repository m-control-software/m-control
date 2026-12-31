import { MControlError } from '@m-control/core';
import {
  type EntryFault,
  type Found,
  type Missing,
  type NotRead,
  type OpenRequest,
  PROCESS,
  type Reading,
  REQUEST,
  TURN,
} from './facts';

// What a source gives is made from files of other programs, so a wrong value can hide in it. It is
// checked here once. Nothing after this has to doubt a field, and one bad entry costs only itself.

type Raw = Record<string, unknown>;
type Check = (value: unknown) => boolean;

const SURFACE = [
  'terminal',
  'vscode',
  'desktop',
] as const satisfies readonly Reading['surface'][];

const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null;
const isBoolean: Check = (value) => typeof value === 'boolean';
const isText: Check = (value) => typeof value === 'string' && value !== '';
const isTime: Check = (value) =>
  typeof value === 'string' &&
  TIME.test(value) &&
  !Number.isNaN(Date.parse(value));
const oneOf =
  (list: readonly unknown[]): Check =>
  (value) =>
    list.includes(value);
const orNull =
  (check: Check): Check =>
  (value) =>
    value === null || check(value);

const isPid = orNull(
  (value) => Number.isSafeInteger(value) && Number(value) > 0
);
const isProcess = orNull(oneOf(PROCESS));

const isRequest: Check = (value) =>
  isObject(value) &&
  isText(value.key) &&
  oneOf(REQUEST)(value.kind) &&
  orNull(isTime)(value.since);

/** Two requests with one key would be one, and a wait would be lost. */
const areRequests: Check = (value) =>
  Array.isArray(value) &&
  value.every(isRequest) &&
  new Set(value.map(({ key }) => key)).size === value.length;

/** The compiler wants every field here. The first one that is wrong is named. */
const FIELDS: { readonly [Field in keyof Reading]: Check } = {
  pid: isPid,
  startTime: orNull(isText),
  agentId: orNull(isText),
  process: isProcess,
  ended: isBoolean,
  turn: orNull(oneOf(TURN)),
  requests: orNull(areRequests),
  finished: orNull(isBoolean),
  since: orNull(isTime),
  verified: isBoolean,
  surface: orNull(oneOf(SURFACE)),
  project: orNull(isText),
  title: orNull(isText),
  branch: orNull(isText),
};
const NAMES = Object.keys(FIELDS) as (keyof Reading)[];
const NOT_READ = ['pid', 'startTime', 'agentId', 'process'] as const;

/** These fields of it and no others, so that nothing unexpected is kept. */
function pick(
  raw: Raw,
  names: readonly (keyof Reading)[],
  instead?: null
): Raw {
  return Object.fromEntries(
    names.map((name) => [
      name,
      instead === undefined || FIELDS[name](raw[name]) ? raw[name] : instead,
    ])
  );
}

const copyOf = (raw: Raw): Reading => {
  const reading = pick(raw, NAMES) as unknown as Reading;
  const requests =
    reading.requests?.map(
      ({ key, kind, since }): OpenRequest => ({
        key,
        kind,
        since,
      })
    ) ?? null;
  return { ...reading, requests };
};

/** The parts of it that are right. */
const partsOf = (raw: Raw) => pick(raw, NOT_READ, null) as unknown as NotRead;

/**
 * What one read gave, as a copy, and what is wrong with single entries of it. It throws when the
 * whole is not what a source has to give.
 */
export function checked(given: unknown): {
  found: Found;
  faults: EntryFault[];
} {
  const raw = isObject(given) ? given : {};
  const { absent, sessions, notRead, missing } = raw;
  const isWhole =
    Array.isArray(missing) &&
    (absent === true ||
      (absent === false && Array.isArray(sessions) && Array.isArray(notRead)));
  if (!isWhole)
    throw new MControlError(
      'A source of sessions gave something that is not `Found`. Compare what its read() ' +
        'returns with packages/agents/src/facts.ts.',
      'AGENT_SOURCE_INVALID'
    );

  const faults: EntryFault[] = [];
  const gone: Missing[] = [];
  const takeMissing = () => {
    for (const entry of missing as unknown[]) {
      if (isObject(entry) && isText(entry.id) && isProcess(entry.process))
        gone.push({ id: entry.id, process: entry.process } as Missing);
      else faults.push({ reason: 'invalid', pid: null, field: 'missing' });
    }
    return gone;
  };
  if (absent === true)
    return { found: { absent, missing: takeMissing() }, faults };

  const good: Reading[] = [];
  const bad: NotRead[] = [];
  const leaveOut = (
    entry: unknown,
    reason: EntryFault['reason'],
    field: string | null
  ) => {
    const parts = partsOf(isObject(entry) ? entry : {});
    bad.push(parts);
    faults.push({ reason, pid: parts.pid, field });
  };
  for (const entry of sessions as unknown[]) {
    const of = isObject(entry) ? entry : {};
    const field = NAMES.find((name) => !FIELDS[name](of[name]));
    if (field === undefined) good.push(copyOf(of));
    else leaveOut(entry, 'invalid', field);
  }
  for (const entry of notRead as unknown[]) leaveOut(entry, 'unreadable', null);
  return {
    found: {
      absent: false,
      sessions: good,
      notRead: bad,
      missing: takeMissing(),
    },
    faults,
  };
}
