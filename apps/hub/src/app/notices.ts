import type { Notice } from '@m-control/contracts';

/** What a start of the hub can find. null: that was not so. */
export interface FoundAtStart {
  /** Where the damaged store is that was replaced. */
  storeReplaced: string | null;
  /** Where the damaged list of devices is. */
  lostDevices: string | null;
  /** Why the list of devices could not be opened. */
  devicesFault: string | null;
  /** The user config could not be used, or a list of profiles in it. Why is in the log. */
  configNotUsed: boolean;
}

/**
 * What the user has to be told without asking. Only the kind: a path has the name of the user in
 * it, and `mctl hub status` says where the file is. Whatever else can go wrong at a start, and
 * the hub runs all the same, belongs here too.
 */
export function noticesOf(found: FoundAtStart): Notice[] {
  const notices: Notice[] = [];
  if (found.storeReplaced !== null) notices.push({ kind: 'store-replaced' });
  if (found.lostDevices !== null) notices.push({ kind: 'devices-lost' });
  if (found.devicesFault !== null) notices.push({ kind: 'devices-not-opened' });
  if (found.configNotUsed) notices.push({ kind: 'config-not-used' });
  return notices;
}
