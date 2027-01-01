import { createHash } from 'crypto';
import * as path from 'path';
import { ConfigError } from '@m-control/core';

// The section `agents` of the user config: which config folders of each agent are read, and what the
// user calls them. A path has the name of the user in it, and a label can be the name of a client. So
// no message here has a value of the config: it says where in the config something is wrong.

/** The agents whose lists this version reads. The item that brings a reader adds its agent. */
const AGENTS = {
  /** Its usual folder is in the home folder, and a `dir` is what CLAUDE_CONFIG_DIR is to it. */
  claude: { called: 'Claude Code', usual: '.claude' },
} as const;
export type ProfiledAgent = keyof typeof AGENTS;

/** One config folder of an agent. */
export interface Profile {
  /**
   * Names the profile in the id of its sessions. It follows from the folder alone, so a new label
   * changes no id. Whoever guesses the path can check it, so it is in no log and no answer.
   */
  readonly key: string;
  /** The word of the user for it. Content, as a title is. */
  readonly label: string | null;
  readonly dir: string;
  /** Whether it is the one that the agent uses when nobody names a folder. */
  readonly isUsual: boolean;
  /** Its place in the list, from 1. null: the usual folder, and the list does not name it. */
  readonly entry: number | null;
}

/** For each agent its profiles. null: the config names none that count, so it has the one of before. */
export type Profiles = {
  readonly [Agent in ProfiledAgent]: readonly Profile[] | null;
} & {
  /** Why a list does not count, as a sentence for the user. */
  readonly problems: readonly string[];
  /** What counts as not there, because this version does not know it. Also sentences. */
  readonly ignored: readonly string[];
};

export interface Machine {
  readonly home: string;
  readonly platform: NodeJS.Platform;
}

/** The key of the one profile of a config without a list, and of the usual folder. */
export const USUAL = 'default';

/** The profiles that a user config names. null: there is no config. */
export function profilesIn(
  config: Readonly<Record<string, unknown>> | null,
  machine: Machine
): Profiles {
  const problems: string[] = [];
  const ignored: string[] = [];
  const result = (claude: readonly Profile[] | null): Profiles => ({
    claude,
    problems,
    ignored,
  });

  const section = config?.['agents'];
  if (isNotSet(section)) return result(null);
  if (!isObject(section)) {
    problems.push('"agents" has to be an object.');
    return result(null);
  }
  ignored.push(...unknownIn(section, 'agents', Object.keys(AGENTS)));

  try {
    return result(listOf('claude', section, machine, ignored));
  } catch (err) {
    if (!(err instanceof ConfigError)) throw err;
    problems.push(err.message);
    return result(null);
  }
}

/** It throws a ConfigError when a rule is broken. */
function listOf(
  agent: ProfiledAgent,
  section: Raw,
  machine: Machine,
  ignored: string[]
): readonly Profile[] | null {
  const { called, usual } = AGENTS[agent];
  const own = section[agent];
  if (isNotSet(own)) return null;
  if (!isObject(own))
    throw new ConfigError(`${called}: "agents.${agent}" has to be an object.`);
  ignored.push(...unknownIn(own, `agents.${agent}`, ['profiles']));

  const list = own['profiles'];
  if (isNotSet(list)) return null;
  if (!Array.isArray(list))
    throw new ConfigError(
      `${called}: "agents.${agent}.profiles" has to be a list of entries.`
    );
  for (const [i, entry] of list.entries())
    if (isObject(entry))
      ignored.push(...unknownOf(entry, `${called}, entry ${i + 1}`, usual));

  const usualDir = resolved(machine, machine.home, usual);
  const profiles: Profile[] = [];
  for (const [i, raw] of (list as unknown[]).entries()) {
    const entry = i + 1;
    const where = `${called}, entry ${entry}`;
    const profile = { ...profileOf(raw, where, usualDir, machine), entry };
    const first = profiles.find(({ key }) => key === profile.key);
    if (first)
      throw new ConfigError(
        `${where}: it is the same folder as entry ${first.entry}. Give it another "dir", or take one of them out. ` +
          `Without "dir", an entry is the usual folder, ${usual} in the home folder.`
      );
    profiles.push(profile);
  }
  // It is always read, so that nobody loses it by not naming it.
  if (profiles.some(({ key }) => key === USUAL)) return profiles;
  return [
    { key: USUAL, label: null, dir: usualDir, isUsual: true, entry: null },
    ...profiles,
  ];
}

function profileOf(
  raw: unknown,
  where: string,
  usualDir: string,
  machine: Machine
): Omit<Profile, 'entry'> {
  if (!isObject(raw))
    throw new ConfigError(
      `${where}: it has to be an object with "label" and "dir".`
    );
  const { label = null, dir = null } = raw;
  if (label !== null && typeof label !== 'string')
    throw new ConfigError(`${where}: "label" has to be a text.`);
  if (dir !== null && typeof dir !== 'string')
    throw new ConfigError(`${where}: "dir" has to be a text with a path.`);
  if (dir !== null && !isWhole(dir, machine))
    throw new ConfigError(
      machine.platform === 'win32'
        ? `${where}: "dir" has to begin with the letter of a drive of this computer, such as D:/agents/claude-work.`
        : `${where}: "dir" has to be an absolute path, such as /home/you/claude-work.`
    );
  const own = dir === null ? usualDir : resolved(machine, dir);
  const isUsual = spelled(own, machine) === spelled(usualDir, machine);
  return {
    key: isUsual ? USUAL : digestOf(spelled(own, machine)),
    label: label?.trim() ? label : null,
    dir: own,
    isUsual,
  };
}

type Raw = Readonly<Record<string, unknown>>;

const isObject = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNotSet = (value: unknown): value is null | undefined =>
  value === null ||
  value === undefined ||
  (Array.isArray(value) && value.length === 0);

/**
 * Whether a path means the same folder from everywhere. For Node on Windows `/d/work` is absolute
 * too, and it is another folder on each drive. One on another computer is never read.
 */
const isWhole = (dir: string, { platform }: Machine) =>
  platform === 'win32'
    ? /^[A-Za-z]:[\\/]/.test(dir)
    : path.posix.isAbsolute(dir);

const resolved = ({ platform }: Machine, ...parts: string[]) =>
  (platform === 'win32' ? path.win32 : path.posix).resolve(...parts);

/** Whether two paths are one folder, as far as their text says it. Windows takes any case. */
const spelled = (dir: string, { platform }: Machine) =>
  platform === 'win32' ? dir.toLowerCase() : dir;

const digestOf = (text: string) =>
  createHash('sha256').update(text).digest('hex').slice(0, 32);

/** The names in an object that are not in the list, by their place: a name can say as much as a value. */
const placesOf = (object: Raw, known: readonly string[]) =>
  Object.keys(object).flatMap((name, i) =>
    known.includes(name) ? [] : [i + 1]
  );

const quoted = (names: readonly string[]) =>
  names.map((name) => `"${name}"`).join(' and ');

const unknownIn = (object: Raw, where: string, known: readonly string[]) =>
  placesOf(object, known).map(
    (place) =>
      `Name ${place} in "${where}" is ignored, because this version does not know it. It knows ${quoted(known)}.`
  );

function unknownOf(entry: Raw, where: string, usual: string): string[] {
  const known = ['label', 'dir'];
  const isUsual = (entry['dir'] ?? null) === null;
  return placesOf(entry, known).map(
    (place) =>
      `${where}: its field ${place} is ignored, because this version does not know it. It knows ${quoted(known)}.` +
      (isUsual
        ? ` The entry has no "dir", so it is the usual folder, ${usual} in the home folder.`
        : '')
  );
}
