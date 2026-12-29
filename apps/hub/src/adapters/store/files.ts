import * as fs from 'fs';
import type { DatabaseSync } from 'node:sqlite';
import * as path from 'path';
import { codeOf, whenFree } from '../when-free';

/**
 * The files of the store in the state folder.
 *
 * `hub.db` is there in full or not at all: a new one is made as `hub.new.db` and renamed. While a
 * hub has it open, and after a crash, the latest changes are in a file next to it. Such a file
 * next to another `hub.db` would damage that one, so the files are always moved together.
 */
const SIDES = ['-wal', '-shm', '-journal'];
const DAMAGED = /^hub\.damaged-[^.]+\.db$/;
const COPY = /^hub\.layout-\d+\.db$/;
const KEPT_COPIES = 2;

/** False only when it is certain. A file that cannot be looked at is there. */
async function isThere(file: string): Promise<boolean> {
  try {
    await fs.promises.stat(file);
    return true;
  } catch (err) {
    if (codeOf(err) === 'ENOENT') return false;
    throw err;
  }
}

export class StoreFiles {
  readonly db: string;
  /** What a start makes before it becomes `hub.db`. */
  readonly next: string;
  private readonly backups: string;

  constructor(
    private readonly stateDir: string,
    private readonly waitsMs?: number[]
  ) {
    this.db = path.join(stateDir, 'hub.db');
    this.next = path.join(stateDir, 'hub.new.db');
    this.backups = path.join(stateDir, 'backups');
  }

  hasDb(): Promise<boolean> {
    return isThere(this.db);
  }

  /**
   * True for less than the smallest page of SQLite. SQLite takes that for a new store, and deletes
   * the changes next to it.
   */
  async isTooShort(): Promise<boolean> {
    return (await fs.promises.stat(this.db)).size < 512;
  }

  /** Throws when a part of the store cannot be read. SQLite does not always say that. */
  async readAll(): Promise<void> {
    for (const file of await this.present(['', ...SIDES])) {
      const handle = await fs.promises.open(this.db + file, 'r');
      try {
        const buffer = Buffer.alloc(1024 * 1024);
        while ((await handle.read(buffer)).bytesRead > 0);
      } finally {
        await handle.close();
      }
    }
  }

  /** An empty file for this user only. SQLite gives its side files the same rights. */
  async makeEmpty(file: string): Promise<void> {
    await this.removeAll(file);
    await fs.promises.writeFile(file, '', { flag: 'wx', mode: 0o600 });
  }

  /** With what SQLite can have left next to it. */
  async removeAll(file: string): Promise<void> {
    for (const side of ['', ...SIDES]) await this.remove(file + side);
  }

  async putInPlace(): Promise<void> {
    await this.rename(this.next, this.db);
  }

  /** The name for a store that is damaged. */
  newDamagedName(): string {
    const time = new Date().toISOString().replace(/[:.]/g, '-');
    return `hub.damaged-${time}.db`;
  }

  /**
   * Moves the store away, with all that belongs to it. Make the next one before: that a
   * `hub.new.db` is there without a `hub.db` shows that a hub was killed in here.
   */
  async setAside(name: string): Promise<void> {
    await this.rename(this.db, path.join(this.stateDir, name));
    await this.moveSides(name);
  }

  /**
   * Finishes what a hub that was killed in setAside() has begun, or takes away what is left of a
   * store that somebody has deleted. The name of the file that was kept, or null.
   */
  async finishSettingAside(): Promise<string | null> {
    const sides = await this.present(SIDES);
    const last = (await this.list(this.stateDir, DAMAGED)).sort().at(-1);
    if (sides.length === 0)
      return last && (await isThere(this.next)) ? last : null;
    const inDir = (name: string) => path.join(this.stateDir, name);
    let name = last;
    for (const side of sides)
      if (name && (await isThere(inDir(name + side)))) name = undefined;
    name ??= this.newDamagedName();
    await this.moveSides(name);
    return (await isThere(inDir(name))) ? name : name + sides[0];
  }

  private async moveSides(name: string): Promise<void> {
    for (const side of await this.present(SIDES))
      await this.rename(this.db + side, path.join(this.stateDir, name + side));
  }

  /** Which of the files of the store are there. */
  private async present(sides: string[]): Promise<string[]> {
    const found = await Promise.all(sides.map((it) => isThere(this.db + it)));
    return sides.filter((_side, index) => found[index]);
  }

  /**
   * A copy of the store as one file, made by SQLite: only it knows what is in the side files.
   * There is one for each layout, so a change that fails again and again takes no other away.
   */
  async copy(db: DatabaseSync, layout: number): Promise<void> {
    await fs.promises.mkdir(this.backups, { recursive: true });
    const file = path.join(this.backups, `hub.layout-${layout}.db`);
    const next = `${file}.new`;
    try {
      await this.makeEmpty(next);
      db.prepare('VACUUM INTO ?').run(next);
      // SQLite leaves that to the system here.
      const handle = await fs.promises.open(next, 'r+');
      try {
        await handle.sync();
      } finally {
        await handle.close();
      }
      await this.rename(next, file);
    } catch (err) {
      // The reason counts. What is left goes before the next copy is made.
      await this.removeAll(next).catch(() => undefined);
      throw err;
    }
  }

  /** The copies of the store, the newest first. */
  async copies(): Promise<string[]> {
    const copies = await Promise.all(
      (await this.list(this.backups, COPY)).map(async (name) => {
        const file = path.join(this.backups, name);
        return { file, time: (await fs.promises.stat(file)).mtimeMs };
      })
    );
    return copies
      .sort((a, b) => b.time - a.time || b.file.localeCompare(a.file))
      .map(({ file }) => file);
  }

  async removeOldCopies(): Promise<void> {
    for (const file of (await this.copies()).slice(KEPT_COPIES))
      await this.remove(file);
  }

  private async remove(file: string): Promise<void> {
    if (!(await isThere(file))) return;
    await whenFree(() => fs.promises.rm(file), this.waitsMs);
  }

  private async rename(from: string, to: string): Promise<void> {
    await whenFree(() => fs.promises.rename(from, to), this.waitsMs);
  }

  private async list(folder: string, pattern: RegExp): Promise<string[]> {
    if (!(await isThere(folder))) return [];
    return (await fs.promises.readdir(folder)).filter((it) => pattern.test(it));
  }
}
