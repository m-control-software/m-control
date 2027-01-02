import { expect, it } from 'vitest';
import type { SessionFiles } from '../src/claude-registry';
import { isTooOld } from '../src/claude-version';

/** The session files of a folder, by their names. A number: how large the file says that it is. */
const files = (folder: Record<string, unknown> | null): SessionFiles => ({
  names: async () => folder && Object.keys(folder),
  look: async (name) => {
    const file = folder?.[name];
    return file === null
      ? null
      : { bytes: typeof file === 'number' ? file : 100 };
  },
  read: async (name) => {
    const file = folder?.[name];
    if (file instanceof Error) throw file;
    return typeof file === 'number'
      ? '{"version":"1.0.0"}'
      : JSON.stringify(file);
  },
});
const version = (text: unknown) => ({ credential: 'x', version: text });
const ask = (folder: Record<string, unknown> | null) =>
  isTooOld(files(folder), (pid) => pid !== 9);

it.each(['2.1.138', '1.10.0', '2.0.999', '1.9.200', '0.0.1', '2.1.138-beta'])(
  'an agent of version %s is too old',
  async (old) => expect(await ask({ '7.json': version(old) })).toBe(true)
);

it.each(['2.1.139', '2.1.358', '2.2.0', '3.0.0', '10.0.0'])(
  'an agent of version %s is not',
  async (one) => expect(await ask({ '7.json': version(one) })).toBe(false)
);

it.each([
  ['no folder', null],
  ['no session', {}],
  ['one without a version', { '7.json': { a: 1 } }],
  ['a version of another form', { '7.json': version('latest') }],
  ['a process that has ended', { '9.json': version('1.0.0') }],
  ['a file that is gone', { '7.json': null }],
  [
    'files of other names',
    {
      '7.key': version('1.0.0'),
      'x7.json': version('1.0.0'),
      '7.json.bak': version('1.0.0'),
      '7x.json': version('1.0.0'),
    },
  ],
  ['a file that is far too large', { '7.json': 65_537 }],
  ['a file that cannot be read', { '7.json': new Error('denied') }],
  [
    'one of two that cannot be read',
    { '7.json': version('1.0.0'), '8.json': new Error('denied') },
  ],
  [
    'a newer one next to it',
    { '7.json': version('1.0.0'), '8.json': version('2.1.140') },
  ],
])('nobody can tell with %s', async (_, folder) =>
  expect(await ask(folder)).toBe(false)
);

it('takes a file however it is written, and a PID of some digits', async () => {
  const folder = { ...files({ '77.json': {} }) };
  folder.read = async () => '{ "version" : "1.0.0" }';
  expect(await isTooOld(folder, (pid) => pid === 77)).toBe(true);
});

it('takes a file of the largest size that counts', async () =>
  expect(await ask({ '7.json': 65_536 })).toBe(true));

it('goes on behind a file that says nothing', async () =>
  expect(
    await ask({
      '9.json': version('3.0.0'),
      '5.json': null,
      '6.json': { a: 1 },
      '7.json': version('1.0.0'),
    })
  ).toBe(true));
