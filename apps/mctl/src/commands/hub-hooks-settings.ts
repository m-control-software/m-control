import * as fs from 'fs';
import * as path from 'path';
import {
  CLAUDE_EVENTS,
  type HookPolicy,
  type HooksChange,
  HOOK_PROGRAM,
  HOOKS_NEED,
  type NotUnderstood,
  changeHooks,
  claudeHook,
  claudePolicies,
  configDirOf,
  isClaudeTooOld,
  profilesIn,
} from '@m-control/agents';
import {
  type Installation,
  globalConfigPath,
  homeFolder,
  loadUserConfig,
} from '@m-control/core';
import {
  type NotRead,
  type NotWritten,
  readForeign,
  replaceForeign,
} from '../foreign-file';
import { commandOf } from './hub-hooks';

/**
 * mctl hub hooks install|remove|status: the hooks of m-control in the settings of Claude Code. What the text becomes is
 * in packages/agents, and how a file is changed is in foreign-file.ts.
 *
 * What is printed here gets pasted. So it names a profile by its label or its number and a file by its name, and it has no
 * path, no text of a settings file and no message of an error: those have both.
 */

const FILE = 'settings.json';
const ACTIONS = ['install', 'remove', 'status'] as const;
export type Action = (typeof ACTIONS)[number];

/** What these commands need to know of the computer. A test gives one of its own. */
export interface Machine {
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
  readonly platform: NodeJS.Platform;
  /** The arguments of Node in a hook. The first one is the launcher of the installed m-control. */
  readonly args: readonly string[];
  policyOf(configDir: string): Promise<HookPolicy>;
}

export interface Asked {
  readonly action: Action;
  /** null: every profile. */
  readonly label: string | null;
}

/** undefined: this is no way to call it. */
export function askedWith([action, ...more]: string[]): Asked | undefined {
  const known = ACTIONS.find((one) => one === action);
  if (known === undefined || more.length > 1) return undefined;
  if (more.length === 0) return { action: known, label: null };
  const [, label] = /^--profile=(.+)$/s.exec(more[0]) ?? [];
  return label === undefined ? undefined : { action: known, label };
}

export function thisMachine(copy: Installation): Machine {
  const [home, env, platform] = [homeFolder(), process.env, process.platform];
  // The hooks run the installed m-control, also when a checkout writes them.
  const installed = path.join(path.dirname(globalConfigPath()), 'app', 'any');
  const root = copy.kind === 'installed' ? copy.root : installed;
  return {
    home,
    env,
    platform,
    args: commandOf({ kind: 'installed', root }, 'claude'),
    policyOf: claudePolicies(env, platform),
  };
}

/** One config folder of Claude Code, and how it is called. */
interface Folder {
  readonly name: string;
  readonly label: string | null;
  readonly dir: string;
  readonly isNear: boolean;
  /** The usual one, which is always looked at, although the config names others only. */
  readonly isExtra: boolean;
}

/** One line for a folder, and whether it is as the command leaves it. */
interface Said {
  readonly isGood: boolean;
  readonly text: string;
  /** Somebody has to do it by hand. */
  readonly byHand?: boolean;
  /** There are new settings, which a running session has to take over. */
  readonly isWritten?: boolean;
}

/** `usage`: what to say for a label that nobody has. Gives the exit code. */
export async function runHookSettings(
  { action, label }: Asked,
  machine: Machine,
  usage: string
): Promise<number> {
  const fail = (text: string) => {
    console.error(text);
    return 1;
  };
  const all = foldersOf(machine);
  if (all === null)
    return fail(
      'The config of m-control cannot be used, so nobody knows which folders of Claude Code are meant. Nothing was changed.\n' +
        'What is wrong: mctl doctor'
    );
  const folders = all.filter((one) => label === null || one.label === label);
  if (folders.length === 0)
    return fail(
      `No profile of Claude Code in the config has that label. Nothing was read.\n${usage}`
    );
  if (action === 'install' && !fs.existsSync(machine.args[0]))
    return fail(
      'The hooks run the installed m-control, and there is none on this computer. Nothing was changed.\n' +
        'Install it first, with scripts/install.ps1 on Windows or scripts/install.sh, and run this again.'
    );

  const said: Said[] = [];
  const policies: HookPolicy[] = [];
  for (const folder of folders) {
    const policy =
      action === 'remove' || !folder.isNear
        ? null
        : await machine.policyOf(folder.dir);
    if (policy) policies.push(policy);
    const one = await DO[action](folder, machine, policy);
    said.push(one);
    const mark = one.isGood && action !== 'status' ? 'OK ' : '';
    (one.isGood ? console.log : console.error)(
      `${mark}Claude Code, ${folder.name}: ${one.text}`
    );
  }
  for (const line of notesOn(action, said, policies)) console.log(line);
  if (action !== 'status' && said.some(({ byHand }) => byHand))
    console.error(BY_HAND[action]());
  return said.every(({ isGood }) => isGood) ? 0 : 1;
}

/** null: the config is there and does not say it. To take the usual folder then could change the wrong file. */
function foldersOf({ home, env, platform }: Machine): Folder[] | null {
  let config: ReturnType<typeof loadUserConfig>;
  try {
    config = loadUserConfig(home);
  } catch {
    // doctor says why, and its message has a path.
    return null;
  }
  const { claude, problems } = profilesIn(config, { home, platform });
  if (problems.length > 0) return null;
  if (claude === null) {
    const { dir, from } = configDirOf(env, home, platform);
    const name =
      from === 'home'
        ? 'the usual folder'
        : 'the folder that CLAUDE_CONFIG_DIR names';
    const isNear = from !== 'network';
    return [{ name, label: null, dir, isNear, isExtra: false }];
  }
  return claude.map(({ label, dir, entry }) => ({
    // In quotes of JSON, so that no sign in it does anything in a terminal.
    name:
      label !== null
        ? JSON.stringify(label)
        : entry === null
          ? 'the usual folder'
          : `entry ${entry} of the config`,
    label,
    dir,
    isNear: !dir.startsWith('\\\\'),
    isExtra: entry === null,
  }));
}

const DO: Record<
  Action,
  (folder: Folder, machine: Machine, policy: HookPolicy | null) => Promise<Said>
> = {
  async status(folder, { args }, policy) {
    const look = looked(folder, args, 'install');
    if (!('change' in look)) {
      return look.why === 'no-folder'
        ? { isGood: true, text: 'not installed. There is no such folder.' }
        : { isGood: false, text: why(look.why) };
    }
    const { found, added, taken, old, isOff } = look.change;
    const state =
      found === 0
        ? 'not installed.'
        : added + taken === 0
          ? 'installed.'
          : 'installed, and not as this version writes it: somebody has changed it, or another version wrote it.';
    const more = [
      policy?.seen ? blocked(policy.seen) : '',
      isOff ? OFF : '',
      old > 0
        ? `${count(old, 'old hook')} of agent-status ${old === 1 ? 'is' : 'are'} there, which nothing needs. To take them out: mctl hub hooks remove`
        : '',
    ];
    return { isGood: true, text: [state, ...more].filter(Boolean).join(' ') };
  },

  async install(folder, { args }, policy) {
    const look = looked(folder, args, 'install');
    if (!('change' in look)) {
      if (look.why === 'no-folder' && folder.isExtra)
        return { isGood: true, text: 'left out, because it is not there.' };
      return refused(look.why);
    }
    if (policy?.seen)
      return {
        isGood: false,
        text: `${blocked(policy.seen)} Nothing was changed, because the hooks would not run.`,
      };
    if (await isClaudeTooOld(folder.dir))
      return {
        isGood: false,
        text: `the Claude Code that runs there now is too old, and would show an error for each hook. It has to be ${HOOKS_NEED} or later. Nothing was changed. Update it, start it again, and run this again.`,
      };
    return written(look, (change) => [
      change.added > 0 ? `${count(change.added, 'hook')} added` : '',
      change.taken > 0
        ? `${count(change.taken, 'hook')} of m-control replaced, which ${change.taken === 1 ? 'was' : 'were'} not as this version writes it`
        : '',
    ]);
  },

  async remove(folder, { args }) {
    const look = looked(folder, args, 'remove');
    if (!('change' in look))
      return look.why === 'no-folder'
        ? { isGood: true, text: 'nothing to take out.' }
        : refused(look.why);
    return written(look, ({ taken }) => [
      taken > 0 ? `${count(taken, 'hook')} taken out` : '',
    ]);
  },
};

type Look =
  | {
      readonly change: HooksChange;
      readonly was: Exclude<ReturnType<typeof readForeign>, NotRead>;
      readonly nothing: string;
    }
  | { readonly why: NotRead | NotUnderstood | 'network' };

function looked(
  { dir, isNear }: Folder,
  args: readonly string[],
  action: 'install' | 'remove'
): Look {
  // A share that does not answer would hold this up, and no session there is read either.
  if (!isNear) return { why: 'network' };
  const was = readForeign(path.join(dir, FILE));
  if (typeof was === 'string') return { why: was };
  const change = changeHooks(was.text, args, action);
  if (typeof change === 'string') return { why: change };
  const nothing =
    action === 'install' ? 'installed already.' : 'nothing to take out.';
  return { change, was, nothing };
}

async function written(
  { change, was, nothing }: Extract<Look, { change: HooksChange }>,
  parts: (change: HooksChange) => string[]
): Promise<Said> {
  const off = change.isOff && nothing.startsWith('installed') ? ` ${OFF}` : '';
  if (change.text === null)
    return { isGood: true, text: `${nothing} Nothing was changed.${off}` };
  const result = await replaceForeign(was, change.text);
  if (result.is !== 'written') return { isGood: false, ...notWritten(result) };
  const done = [
    ...parts(change),
    change.old > 0
      ? `${count(change.old, 'old hook')} of agent-status taken out`
      : '',
  ].filter(Boolean);
  const copy = result.backup
    ? ` The file from before is next to it, with every token that it had: ${result.backup}`
    : '';
  const surplus = result.isTooMany
    ? ' An older copy could not be taken away.'
    : '';
  return {
    isGood: true,
    isWritten: true,
    text: `${done.join(', ')}.${copy}${surplus}${off}`,
  };
}

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

const PLACES = {
  server: 'the settings that the server of Claude sent',
  computer: 'the managed settings of this computer',
  registry: 'the registry of this computer',
};
const blocked = ({ setting, place }: NonNullable<HookPolicy['seen']>) =>
  `Blocked by policy: ${setting} in ${PLACES[place]}.`;
const OFF =
  'Claude Code runs no hook of these settings, because disableAllHooks is on in them.';

const refused = (reason: Exclude<Look, { change: HooksChange }>['why']) => ({
  isGood: false,
  text: `${why(reason)} Nothing was changed.`,
  byHand: reason !== 'no-folder' && reason !== 'network',
});

/** What is wrong with a file, in one sentence. */
const WHY: Record<NotRead | NotUnderstood | 'network', string> = {
  'no-folder':
    'there is no such folder. Start Claude Code with it once, or correct its "dir" in the config.',
  network:
    'its folder is on another computer, and such a folder is never read.',
  link: `${FILE} is a link, or has a second name somewhere else, so it may belong to another folder.`,
  'no-file': `${FILE} is no file.`,
  'too-large': `${FILE} is larger than a megabyte.`,
  unreadable: `${FILE} cannot be read.`,
  'no-text': `${FILE} is not text in UTF-8.`,
  'not-json': `${FILE} is not plain JSON. Claude Code does not take a file with comments either.`,
  'no-object': `${FILE} is JSON, and no object.`,
  hooks: `"hooks" in ${FILE} is not an object with a list for each event.`,
  'not-exact': `${FILE} has something that would not be the same after a change: a name that is there twice, a number that is too long, or a name that is a number.`,
};
const why = (reason: keyof typeof WHY) => WHY[reason];

function notWritten(result: {
  readonly is: NotWritten;
  readonly code?: string;
  readonly backup?: string | null;
}): { text: string; byHand?: boolean } {
  const code = result.code ? ` (${result.code})` : '';
  const same = 'Nothing was changed.';
  switch (result.is) {
    case 'protected':
      return {
        text: `${FILE} is protected: you may not write to it. ${same}`,
        byHand: true,
      };
    case 'no-backup':
      return {
        text: `the copy of ${FILE} could not be written${code}. ${same}`,
      };
    case 'not-written':
      return { text: `the new ${FILE} could not be written${code}. ${same}` };
    case 'changed':
      return {
        text: `another program has changed ${FILE} at this moment. ${same} Run this again.`,
      };
    case 'not-replaced':
      return {
        text: `${FILE} could not be replaced${code}. Another program may have it open. ${same} Run this again.`,
      };
    case 'not-kept':
      return {
        text:
          `it was written, and right after that ${FILE} was another one. Look with: mctl hub hooks status` +
          (result.backup ? `. The file from before: ${result.backup}` : ''),
      };
  }
}

/** What is true for all of them, once. */
function notesOn(
  action: Action,
  said: readonly Said[],
  policies: readonly HookPolicy[]
): string[] {
  if (action === 'remove' || policies.length === 0) return [];
  const seen = policies.some((policy) => policy.seen);
  const unread = policies.some((policy) => policy.isUnread)
    ? ' One place where there can be one could not be read.'
    : '';
  const proof = seen
    ? 'That a policy was seen is no proof: m-control does not know which one wins when there are several.'
    : 'm-control saw no policy that blocks hooks, which is no proof: one from the server of Claude may not be visible on this computer.';
  const notes = [
    `${proof}${unread} In Claude Code, /status and /hooks say more.`,
  ];
  if (action === 'status')
    notes.push(
      `This is about ${FILE} of the user alone. The hooks need Claude Code ${HOOKS_NEED} or later.`
    );
  else if (said.some(({ isWritten }) => isWritten))
    notes.push(
      'A session that runs now takes the hooks over by itself. If it does not, start it again.'
    );
  return notes;
}

/** With a word in the place of the home folder, because nothing here prints one. Node takes `/` on Windows too. */
const ENTRY = () =>
  JSON.stringify({
    hooks: [
      claudeHook(
        commandOf(
          { kind: 'installed', root: '<home>/.m-control/app/any' },
          'claude'
        ).map((arg) => arg.replaceAll('\\', '/'))
      ),
    ],
  });
const BY_HAND = {
  install: () =>
    `To do it by hand, add this entry to the lists ${CLAUDE_EVENTS.map((event) => `"${event}"`).join(' and ')} of "hooks" in ${FILE},\n` +
    `with your home folder in the place of <home>:\n  ${ENTRY()}`,
  remove: () =>
    `To do it by hand, take out of "hooks" in ${FILE} what has ${HOOK_PROGRAM} in its "args", or\n` +
    'claude-session-hook.js in its "command".',
};
