import { createHash, randomBytes, randomUUID } from 'crypto';
import type { Secrets } from '../app/devices';

/**
 * Credentials and codes. The digest is a contract: a browser and the settings of an agent keep
 * their credential over an update and a rollback, and any version has to know it again by
 * SHA-256 of the whole text.
 */
export const secrets: Secrets = {
  random: () => randomBytes(32).toString('base64url'),
  digest: (secret) => createHash('sha256').update(secret).digest('hex'),
  id: () => randomUUID(),
};
