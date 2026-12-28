import * as path from 'path';
import { globalConfigPath } from './config';
import { ConfigError } from './errors';
import { Installation } from './installation';

/**
 * Where the hub of a copy lives (ADR-0016): an installed one and the one of a checkout
 * run next to each other, so each has a state folder and a port of its own.
 *
 * Both ports are free in the list of IANA, and below the ranges that Linux and Windows
 * give to outgoing connections, where Hyper-V reserves its own.
 */
type Kind = Installation['kind'];

const PLACES = {
  installed: { folder: 'state', port: 29640 },
  checkout: { folder: 'state-dev', port: 29641 },
} as const satisfies Record<Kind, { folder: string; port: number }>;

export function hubStateDir(kind: Kind, env = process.env): string {
  const other = env['M_CONTROL_STATE_DIR'];
  return other
    ? path.resolve(other)
    : path.join(path.dirname(globalConfigPath()), PLACES[kind].folder);
}

/** 0 stands for a free port that the system chooses. */
export function hubPort(kind: Kind, env = process.env): number {
  const other = env['M_CONTROL_HUB_PORT'];
  if (!other) return PLACES[kind].port;
  const port = Number(other);
  if (!/^\d+$/.test(other) || port > 65535) {
    throw new ConfigError(
      `M_CONTROL_HUB_PORT has to be a whole number from 0 to 65535, but it is "${other}". ` +
        `Correct it, or unset it to use port ${PLACES[kind].port}.`
    );
  }
  return port;
}
