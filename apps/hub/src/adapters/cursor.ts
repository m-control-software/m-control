import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import type { Cursors } from '../app/stream';

const KIND = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** Enough for any number of changes, and always the same, so that the length says nothing. */
const NUMBER_BYTES = 6;
const BYTES = IV_BYTES + TAG_BYTES + NUMBER_BYTES;

/**
 * The cursors of one run of the hub: the number of a change, encrypted, with a key that is in
 * memory only. So nobody reads a count from one, one that somebody made up is noticed, and one of
 * another run cannot be opened. Neither can one that was made for another device: what that
 * one had is not what this one may have.
 */
export function newCursors(): Cursors {
  const key = randomBytes(32);
  return {
    seal(number, device) {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(KIND, key, iv);
      cipher.setAAD(Buffer.from(JSON.stringify(device)));
      const plain = Buffer.alloc(NUMBER_BYTES);
      plain.writeUIntBE(number, 0, NUMBER_BYTES);
      const sealed = Buffer.concat([cipher.update(plain), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), sealed]).toString(
        'base64url'
      );
    },
    open(cursor, device) {
      const all = Buffer.from(cursor, 'base64url');
      // Node ignores what is no base64url, so only the text that was handed out is one.
      if (all.length !== BYTES || all.toString('base64url') !== cursor)
        return undefined;
      const iv = all.subarray(0, IV_BYTES);
      const decipher = createDecipheriv(KIND, key, iv, {
        authTagLength: TAG_BYTES,
      });
      decipher.setAAD(Buffer.from(JSON.stringify(device)));
      decipher.setAuthTag(all.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
      const plain = decipher.update(all.subarray(IV_BYTES + TAG_BYTES));
      try {
        decipher.final();
      } catch {
        // Of another run or another device, damaged, or made up. The client gets a snapshot.
        return undefined;
      }
      return plain.readUIntBE(0, NUMBER_BYTES);
    },
  };
}
