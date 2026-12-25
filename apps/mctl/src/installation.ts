import * as fs from 'fs';
import * as path from 'path';
import { ConfigError } from '@m-control/core';

/**
 * Which copy of m-control this is (ADR-0016). An installed version has the
 * layout of a checkout, so everything that belongs to a copy (its tools, later
 * its hub) is found the same way: relative to the folder above `apps/mctl`.
 */
export interface Installation {
  kind: 'installed' | 'checkout';
  /** The folder of the version, or of the checkout. */
  root: string;
  /** `0.3.0-1a2b3c4` when installed, `0.3.0-dev` in a checkout. */
  version: string;
}

/**
 * The folder that holds `apps/mctl`, for a file anywhere below that: the
 * sources, the compiled files and the bundle. Null for a bundle that was copied
 * somewhere else, as the installers did before ADR-0016.
 */
export function findRoot(from: string = __dirname): string | null {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const parent = path.dirname(dir);
    if (path.basename(dir) === 'mctl' && path.basename(parent) === 'apps') {
      return path.dirname(parent);
    }
    if (parent === dir) return null;
  }
}

/** One text field of a JSON file. Undefined when either is not there. */
function readField(file: string, field: string): string | undefined {
  if (!fs.existsSync(file)) return undefined;
  let content: Record<string, unknown> | null;
  try {
    content = JSON.parse(fs.readFileSync(file, 'utf-8'));
  } catch (err) {
    throw new ConfigError(
      `Cannot read ${file}: ${err instanceof Error ? err.message : String(err)}. ` +
        `Run the installer again.`
    );
  }
  const value = content?.[field];
  return typeof value === 'string' ? value : undefined;
}

export function describeInstallation(root: string): Installation {
  const installed = readField(path.join(root, 'install.json'), 'version');
  if (installed !== undefined) {
    return { kind: 'installed', root, version: installed };
  }
  const version = readField(path.join(root, 'package.json'), 'version');
  return { kind: 'checkout', root, version: `${version ?? 'unknown'}-dev` };
}

/**
 * The version that `mctl rollback` goes back to, for an installed version.
 * Throws when current.json is damaged. `describeInstallation` does not read that
 * file: the installer asks a new version for its name in order to repair it.
 */
export function previousVersion(root: string): string | undefined {
  return readField(path.join(path.dirname(root), 'current.json'), 'previous');
}
