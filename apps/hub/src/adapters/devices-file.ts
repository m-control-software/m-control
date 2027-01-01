import { Id } from '@m-control/contracts';
import { MControlError, hubDevicesFile } from '@m-control/core';
import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';
import type { DeviceList } from '../app/devices';
import { WAITS_MS, codeOf, whenFree } from './when-free';

/**
 * `devices.json` in the state folder. It belongs to no version: an older and a newer hub read
 * and write the same file after an update and a rollback, so this is a contract.
 *
 * - `formatVersion` 1 is only ever extended. A new field is optional for whoever reads it.
 * - A hub keeps what it does not know: a field, a client, a place, a scope.
 * - `digest` stays what it is, see secrets.ts.
 * - `lastSeenAt` is when a device last had a stream, or null when it never had one. An entry without
 *   it is from an older hub, which keeps the field and does not update it.
 * - `replaced`, if it is there, is the name of the damaged file that this one has replaced. It
 *   goes when a hub has run, which has told the user. An older hub leaves it as it is.
 * - A change that breaks one of these needs a file with another name.
 *
 * The file has no credential in it, but whoever can write it can add a device.
 */
const DevicesFile = z.looseObject({
  formatVersion: z.literal(1),
  hubId: Id,
  devices: z.array(
    z.looseObject({
      id: Id,
      client: z.string(),
      place: z.string(),
      scopes: z.array(z.string()),
      digest: z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .nullable(),
      createdAt: z.string(),
    })
  ),
});

export interface OpenDevicesFile {
  /** undefined: there was no file, or it is one of the two below. */
  list: DeviceList | undefined;
  /** Where the file is whose content was wrong, until a hub has run. null: nothing was lost. */
  lost: string | null;
  /**
   * The code of the error when the file could not be opened. It can be a good one, so it stays
   * as it is, and save() rejects for as long as this hub runs.
   */
  fault: string | null;
  /**
   * Resolves when the list is on the disk. When it rejects, the old file is still there. One write
   * waits for the other, also for that of told().
   */
  save(list: DeviceList): Promise<void>;
  /** The hub runs, so it can tell now what was lost, and the next one has no need to. */
  told(): Promise<void>;
}

async function isThere(file: string): Promise<boolean> {
  try {
    await fs.promises.stat(file);
    return true;
  } catch {
    // Whatever it is, nothing depends on it but a notice.
    return false;
  }
}

/** Only the hub that has the lock may call this: it is the only one that writes. */
export async function openDevicesFile(
  stateDir: string,
  waitsMs = WAITS_MS
): Promise<OpenDevicesFile> {
  const file = hubDevicesFile(stateDir);
  const unreadable = path.join(stateDir, 'devices.unreadable.json');
  const next = path.join(stateDir, 'devices.new.json');
  /** The content of the file is wrong, and nobody has a copy of it yet. */
  let isInTheWay = false;
  let fault: string | null = null;

  async function moveAway(): Promise<void> {
    await whenFree(() => fs.promises.rename(file, unreadable), waitsMs);
    isInTheWay = false;
  }

  async function read(): Promise<DeviceList | undefined> {
    let content: string;
    try {
      content = await whenFree(
        () => fs.promises.readFile(file, 'utf-8'),
        waitsMs
      );
    } catch (err) {
      if (codeOf(err) !== 'ENOENT') fault = codeOf(err);
      return undefined;
    }
    try {
      return DevicesFile.parse(JSON.parse(content));
    } catch {
      // What is wrong with it is in the file, which stays.
      isInTheWay = true;
      return undefined;
    }
  }

  let list = await read();
  let lost: string | null = null;
  if (list?.replaced !== undefined) {
    const { replaced, ...rest } = list;
    if (typeof replaced === 'string') lost = unreadable;
    list = rest as DeviceList;
  } else if (!list && !fault && !isInTheWay && (await isThere(unreadable))) {
    // Moved away by a hub that could not save a new list. Nobody can have told that.
    lost = unreadable;
  }
  if (isInTheWay) {
    try {
      await moveAway();
      lost = unreadable;
    } catch {
      // write() tries it again, and writes nothing before it is done.
      lost = file;
    }
  }

  /** What is in the file, as far as this hub knows. */
  let current = list;
  let isUntold = lost !== null;

  let last: Promise<unknown> = Promise.resolve();
  /** Two writes at once would share the file that is renamed at the end. */
  function inTurn(act: () => Promise<void>): Promise<void> {
    const turn = last.then(act);
    last = turn.catch(() => undefined);
    return turn;
  }

  async function write(content: DeviceList): Promise<void> {
    if (fault !== null)
      throw new MControlError(
        `${file} could not be opened when this hub started (${fault}). Nothing was changed. When it is free, stop the hub and start the hub again.`,
        'DEVICES_NOT_OPENED'
      );
    if (isInTheWay) await moveAway();
    const written = isUntold
      ? { ...content, replaced: path.basename(unreadable) }
      : content;
    try {
      // A crash can have left one, with rights of its own.
      await fs.promises.rm(next, { force: true });
      const handle = await fs.promises.open(next, 'wx', 0o600);
      try {
        await handle.writeFile(`${JSON.stringify(written, null, 2)}\n`);
        // Or a power cut could leave the new name with nothing behind it.
        await handle.sync();
      } finally {
        await handle.close();
      }
      await whenFree(() => fs.promises.rename(next, file), waitsMs);
      current = content;
    } catch (err) {
      await fs.promises.rm(next, { force: true }).catch(() => undefined);
      throw err;
    }
  }

  return {
    list,
    lost,
    fault,
    save: (content) => inTurn(() => write(content)),
    told: () =>
      inTurn(async () => {
        if (!isUntold || current === undefined) return;
        isUntold = false;
        try {
          await write(current);
        } catch (err) {
          isUntold = true;
          throw err;
        }
      }),
  };
}
