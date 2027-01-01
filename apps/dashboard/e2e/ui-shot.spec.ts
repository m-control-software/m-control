import { execFile } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';

/** `pnpm ui:shot` without its build. It has a hub and a browser of its own. */
const SCRIPT = fileURLToPath(
  new URL('../../../scripts/ui-shot.mjs', import.meta.url)
);

test('ui:shot writes a picture of each screen, dark and light', async () => {
  const out = test.info().outputPath('shots');
  // It fails when the script does, with what that one said.
  await promisify(execFile)(process.execPath, [
    SCRIPT,
    '--scene=long-names',
    `--out=${out}`,
  ]);

  const sizes: Record<string, string> = {};
  const pictures = new Set<string>();
  for (const file of (await readdir(out)).sort()) {
    const picture = await readFile(join(out, file));
    // Where every PNG has them.
    sizes[file] = `${picture.readUInt32BE(16)} × ${picture.readUInt32BE(20)}`;
    pictures.add(picture.toString('base64'));
  }
  expect(sizes).toEqual({
    'long-names-0-desktop-dark.png': '1920 × 1080',
    'long-names-0-desktop-light.png': '1920 × 1080',
    'long-names-0-strip-dark.png': '2560 × 720',
    'long-names-0-strip-light.png': '2560 × 720',
    'long-names-0-ultrawide-dark.png': '3440 × 1440',
    'long-names-0-ultrawide-light.png': '3440 × 1440',
  });
  expect(pictures.size, 'dark and light are not the same').toBe(6);
});

test('ui:shot names the places when there is none of that name', async () => {
  const out = test.info().outputPath('shots');
  const run = promisify(execFile)(process.execPath, [
    SCRIPT,
    '--place=nowhere',
    `--out=${out}`,
  ]);
  await expect(run).rejects.toMatchObject({
    code: 1,
    stderr:
      "ui-shot: the page has no place 'nowhere'. It has settings, settings/alerts, settings/appearance, settings/keyboard, settings/about, kitchen-sink.\n",
  });
  expect(await readdir(out), 'pictures of nothing').toEqual([]);
});
