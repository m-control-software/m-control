import { spawn } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openStore } from '../src/adapters/store';
import { idOf } from './entities';

/**
 * The store while another program has the file, as a scanner does. Only Windows refuses anything
 * then. store.test.ts shows the same for every system, with faults that it makes itself.
 */

let state: string;
const file = () => path.join(state, 'hub.db');
const open = (waitMs?: number) =>
  openStore({
    stateDir: state,
    copy: { kind: 'checkout', root: state, version: '1.0.0-dev' },
    waitMs,
    onLeftOver: (err) => {
      throw err;
    },
  });

beforeEach(async () => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub store held '));
  const store = await open();
  const device = {
    id: idOf(1),
    client: 'browser',
    place: 'this-machine',
  } as const;
  for (let i = 0; i < 200; i++)
    store.audit.add({
      at: new Date(),
      kind: 'device-added',
      device: { ...device, scopes: [] },
    });
  store.close();
});
afterEach(() => {
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

/** Another program that opens the file like this, until `letGo` is called. */
async function held(how: string): Promise<{ letGo(): Promise<void> }> {
  const name = file().replaceAll("'", "''");
  const holder = spawn(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `$f = [IO.File]::Open('${name}', ${how}; [Console]::WriteLine('held'); [void][Console]::ReadLine(); $f.Close()`,
    ],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] }
  );
  const ended = new Promise((resolve) => holder.once('close', resolve));
  await new Promise((resolve) => holder.stdout.once('data', resolve));
  return {
    async letGo() {
      holder.stdin.end('\n');
      await ended;
    },
  };
}

describe.runIf(process.platform === 'win32')(
  'a store that another program has',
  { timeout: 60_000 },
  () => {
    it.each([
      ['has for itself', `'Open', 'Read', 'None')`],
      [
        'has locked in its middle',
        `'Open', 'ReadWrite', 'ReadWrite'); $f.Lock(4096, 12288)`,
      ],
    ])(
      'is left as it is, and opened when it is free: one that it %s',
      async (_what, how) => {
        const before = fs.readFileSync(file());
        const holder = await held(how);
        await expect(open(0)).rejects.toThrow('It was not changed');
        const opening = open(10_000);
        await holder.letGo();
        const store = await opening;
        expect(store.replaced).toBeNull();
        store.close();
        expect(fs.readdirSync(state)).toEqual(['hub.db']);
        // Only the proof that it can be written has touched it.
        expect(fs.readFileSync(file()).length).toBe(before.length);
      }
    );

    it('is set aside when it is damaged, as soon as it can be renamed', async () => {
      fs.writeFileSync(file(), 'damaged'.repeat(1000));
      const holder = await held(`'Open', 'Read', 'Read')`);
      const opening = open();
      await new Promise((resolve) => setTimeout(resolve, 200));
      await holder.letGo();
      const store = await opening;
      expect(fs.readFileSync(store.replaced as string, 'utf-8')).toMatch(
        /^damaged/
      );
      store.close();
    });
  }
);
