import { Id } from '@m-control/contracts';
import { MControlError, hubDevicesFile } from '@m-control/core';
import * as fs from 'fs';
import * as path from 'path';
import { z } from 'zod';
import type { DeviceList } from '../app/devices';

/**
 * `devices.json` in the state folder. It belongs to no version: an older and a newer hub read
 * and write the same file after an update and a rollback, so this is a contract.
 *
 * - `formatVersion` 1 is only ever extended. A new field is optional for whoever reads it.
 * - A hub keeps what it does not know: a field, a client, a place, a scope.
 * - `digest` stays what it is, see secrets.ts.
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

/** What Windows says while a scanner, an indexer or an editor has the file. It passes. */
const HELD = ['EPERM', 'EACCES', 'EBUSY'];
/** Together less than the time that a stop gives to a request. */
const WAITS_MS = [10, 20, 50, 100, 200, 400, 800];

export interface OpenDevicesFile {
  /** undefined: there was no file, or it is one of the two below. */
  list: DeviceList | undefined;
  /** Where the file is whose content is wrong. null: nothing was lost. */
  lost: string | null;
  /**
   * The code of the error when the file could not be opened. It can be a good one, so it stays
   * as it is, and save() rejects for as long as this hub runs.
   */
  fault: string | null;
  /** Resolves when the list is on the disk. When it rejects, the old file is still there. */
  save(list: DeviceList): Promise<void>;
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

  async function whenFree<T>(act: () => Promise<T>): Promise<T> {
    for (const wait of waitsMs) {
      try {
        return await act();
      } catch (err) {
        if (!HELD.includes(codeOf(err))) throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    return act();
  }

  async function moveAway(): Promise<void> {
    await whenFree(() => fs.promises.rename(file, unreadable));
    isInTheWay = false;
  }

  async function read(): Promise<DeviceList | undefined> {
    let content: string;
    try {
      content = await whenFree(() => fs.promises.readFile(file, 'utf-8'));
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

  const list = await read();
  let lost: string | null = null;
  if (isInTheWay) {
    try {
      await moveAway();
      lost = unreadable;
    } catch {
      // save() tries it again, and writes nothing before it is done.
      lost = file;
    }
  }

  return {
    list,
    lost,
    fault,
    async save(content) {
      if (fault !== null)
        throw new MControlError(
          `${file} could not be opened when this hub started (${fault}). Nothing was changed. When it is free, stop the hub and start the hub again.`,
          'DEVICES_NOT_OPENED'
        );
      if (isInTheWay) await moveAway();
      try {
        // A crash can have left one, with rights of its own.
        await fs.promises.rm(next, { force: true });
        const handle = await fs.promises.open(next, 'wx', 0o600);
        try {
          await handle.writeFile(`${JSON.stringify(content, null, 2)}\n`);
          // Or a power cut could leave the new name with nothing behind it.
          await handle.sync();
        } finally {
          await handle.close();
        }
        await whenFree(() => fs.promises.rename(next, file));
      } catch (err) {
        await fs.promises.rm(next, { force: true }).catch(() => undefined);
        throw err;
      }
    },
  };
}

const codeOf = (err: unknown): string =>
  String((err as NodeJS.ErrnoException | undefined)?.code);
