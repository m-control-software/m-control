import { CONTRACT_VERSION, Health } from '@m-control/contracts';

/** Everybody may read it, so it says nothing about the machine or the version. */
export function health(): Health {
  return { status: 'ok', contractVersion: CONTRACT_VERSION };
}
