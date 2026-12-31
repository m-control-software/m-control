import * as fs from 'fs';
import * as path from 'path';
import { globalConfigPath } from './config';
import { ConfigError } from './errors';
import { Installation } from './installation';

/**
 * Where the hub of a copy lives (ADR-0016): an installed one and the one of a checkout
 * run next to each other, so each has a state folder and a port of its own.
 *
 * Both ports are free in the list of IANA, and below the ranges that Linux and Windows
 * give to outgoing connections, where Hyper-V reserves its own. So are the two of the demo.
 *
 * A demo hub, whose sessions are made up, is a second hub of the same copy (B-106). Wherever the
 * state folder is, its own is inside of that one, and it never takes the port of the real hub: the
 * address of a hub is a bookmark, and what a browser keeps belongs to it.
 */
type Kind = Installation['kind'];

const PLACES = {
  installed: { folder: 'state', port: 29640, demoPort: 29642 },
  checkout: { folder: 'state-dev', port: 29641, demoPort: 29643 },
} as const satisfies Record<
  Kind,
  { folder: string; port: number; demoPort: number }
>;

export function hubStateDir(
  kind: Kind,
  env = process.env,
  isDemo = false
): string {
  const other = env['M_CONTROL_STATE_DIR'];
  const real = other
    ? path.resolve(other)
    : path.join(path.dirname(globalConfigPath()), PLACES[kind].folder);
  return isDemo ? path.join(real, 'demo') : real;
}

/** The variable that replaces the port. A message about the port has to name the right one. */
export const hubPortVariable = (isDemo: boolean) =>
  isDemo ? 'M_CONTROL_DEMO_PORT' : 'M_CONTROL_HUB_PORT';

/** 0 stands for a free port that the system chooses. */
export function hubPort(kind: Kind, env = process.env, isDemo = false): number {
  const variable = hubPortVariable(isDemo);
  const usual = PLACES[kind][isDemo ? 'demoPort' : 'port'];
  const other = env[variable];
  if (!other) return usual;
  const port = Number(other);
  if (!/^\d+$/.test(other) || port > 65535) {
    throw new ConfigError(
      `${variable} has to be a whole number from 0 to 65535, but it is "${other}". ` +
        `Correct it, or unset it to use port ${usual}.`
    );
  }
  return port;
}

/** Says that a state folder belongs to a demo. Only that it is there counts, never what is in it. */
export const hubDemoMark = (stateDir: string) =>
  path.join(stateDir, 'demo.txt');

/**
 * What to do with M_CONTROL_STATE_DIR when it names the folder of a demo itself. Not "the folder above":
 * it can name a link, and nobody reaches the demo through the folder above that.
 */
export const SET_FOR_DEMO =
  'set it as it was when that demo was started, or unset it if it was not set';

/**
 * Why a hub must not use this state folder: it has the state of the other kind. undefined: it may.
 * Made-up data never gets into the state of a real hub, and a demo never works with real state.
 */
export function whyNotThisFolder(
  stateDir: string,
  isDemo: boolean
): string | undefined {
  const mark = hubDemoMark(stateDir);
  const isMarked = fs.existsSync(mark);
  if (!isDemo)
    return isMarked
      ? `${stateDir} belongs to a demo hub, whose sessions are made up, so no other hub starts there. Nothing in it was changed.\n` +
          `Correct M_CONTROL_STATE_DIR if you have set it. To start the demo, ${SET_FOR_DEMO}, and use --demo.`
      : undefined;
  const real = ['devices.json', 'hub.db'].filter((name) =>
    fs.existsSync(path.join(stateDir, name))
  );
  return isMarked || real.length === 0
    ? undefined
    : `${stateDir} has the state of a hub that is no demo (${real.join(', ')}), so no demo starts there. Nothing in it was changed.\n` +
        `Correct M_CONTROL_STATE_DIR if you have set it. If only a demo has ever used the folder, its mark is gone: ${mark}. Then delete the folder.`;
}

/** A text with the commands of the demo in the place of those of the real hub. */
export const withDemoCommands = (text: string) =>
  text.replace(
    /\bmctl hub (?:start|stop|status|open|devices remove|devices(?! remove))\b(?! --demo)/g,
    '$& --demo'
  );
