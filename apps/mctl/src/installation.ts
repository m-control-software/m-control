import * as core from '@m-control/core';

/** Which copy of m-control this is. The rules are in core: the hub has the same. */
export { describeInstallation, previousVersion } from '@m-control/core';

/** The folder of the copy that this file, or the bundle made from it, belongs to. */
export function findRoot(from: string = __dirname): string | null {
  return core.findRoot('mctl', from);
}
