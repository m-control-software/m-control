import * as fs from 'fs';
import * as path from 'path';
import { type Profile, configDirOf, profilesIn } from '@m-control/agents';
import { loadUserConfig } from '@m-control/core';

/** How doctor says what it found. */
export interface Findings {
  ok(text: string): void;
  warn(text: string): void;
  fail(text: string): void;
}

export interface Terminal {
  readonly home: string;
  readonly env: NodeJS.ProcessEnv;
  readonly platform: NodeJS.Platform;
}

const USUAL = '.claude in the home folder';

/**
 * The profiles of the agents, as a hub would read them that is started now. What doctor says gets
 * pasted, so a profile is named by the number of its entry: never its label, its path or any other
 * value of the config.
 */
export function checkProfiles(say: Findings, terminal: Terminal): void {
  const { home, platform } = terminal;
  let config: ReturnType<typeof loadUserConfig>;
  try {
    config = loadUserConfig(home);
  } catch {
    // Why is under "Config".
    say.warn(
      'the profiles were not checked, because the config cannot be used. A hub that is started now reads only one config folder of each agent'
    );
    return;
  }
  const { claude, problems, ignored } = profilesIn(config, { home, platform });
  problems.forEach(say.fail);
  ignored.forEach(say.warn);
  if (claude === null) return sayTheOneFolder(say, terminal, problems.length);

  const folders = claude.map((profile) => {
    const own = { name: nameOf(profile), real: realPathOf(profile.dir) };
    sayProfile(say, profile, own.name);
    return own;
  });
  folders.forEach(({ name, real }, i) => {
    const first = folders.slice(0, i).find((other) => other.real === real);
    if (first)
      say.warn(
        `Claude Code, ${name}: its path leads to the same folder as ${first.name}, so the sessions there are shown twice. Take one of them out`
      );
  });
  sayVariable(say, terminal, folders);
}

/** Without a list that counts. */
function sayTheOneFolder(
  say: Findings,
  { env, home, platform }: Terminal,
  problems: number
): void {
  const { from } = configDirOf(env, home, platform);
  const why = problems
    ? 'Claude Code: no entry of its list counts until that is corrected.'
    : 'Claude Code: the config names no profile.';
  const reads = 'A hub that is started in this terminal reads';
  if (from === 'network')
    return say.warn(
      `${why} ${reads} nothing: CLAUDE_CONFIG_DIR names a folder on another computer`
    );
  const one =
    from === 'home' ? USUAL : 'the folder that CLAUDE_CONFIG_DIR names';
  (problems ? say.warn : say.ok)(`${why} ${reads} ${one}`);
}

const nameOf = ({ entry }: Profile) =>
  entry === null ? 'the usual folder' : `entry ${entry}`;

function sayProfile(say: Findings, profile: Profile, name: string): void {
  const { entry, isUsual, label, dir } = profile;
  if (entry === null) return say.ok(`Claude Code: its usual folder, ${USUAL}`);
  const where = `Claude Code, ${name}:`;
  // The usual one is always read, and nobody has mistyped it.
  if (!isUsual && !isFolder(dir))
    return say.warn(
      `${where} there is no folder at its "dir". Nothing is read there until there is one`
    );
  const words = label === null ? 'without a label' : 'with a label';
  say.ok(`${where} ${isUsual ? `its usual folder, ${USUAL}, ` : ''}${words}`);
}

/** Claude Code in this terminal writes its sessions there, and nobody would see them. */
function sayVariable(
  say: Findings,
  { env, home, platform }: Terminal,
  folders: readonly { readonly real: string }[]
): void {
  if (!env['CLAUDE_CONFIG_DIR']) return;
  const { dir, from } = configDirOf(env, home, platform);
  const isNear = from !== 'network';
  if (isNear && folders.some(({ real }) => real === realPathOf(dir))) return;
  say.warn(
    'Claude Code: CLAUDE_CONFIG_DIR in this terminal names a folder that is no profile, so its sessions are not shown. ' +
      (isNear
        ? 'An entry with that folder as its "dir" would change it'
        : 'It is on another computer, and such a folder is never read')
  );
}

function isFolder(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    // Why does not matter: nothing can be read there now.
    return false;
  }
}

/** Where a path leads. Windows takes a name in any case. */
function realPathOf(dir: string): string {
  let real: string;
  try {
    real = fs.realpathSync.native(dir);
  } catch {
    // It is not there, so nothing else leads to it.
    real = path.resolve(dir);
  }
  return process.platform === 'win32' ? real.toLowerCase() : real;
}
