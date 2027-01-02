import { expect, it } from 'vitest';
import { Sources } from '../src/index';
import { FakeClock } from './fake-clock';
import { MadeUp, says } from './made-up-files';
import { HUB, LATER, START } from './readings';
import { MARK } from './recording';

/** From the id of a session to its process and its folder, through the reader of a hub. */

const FOLDER = `/work/${MARK}/shop`;
const FILE = '12.json';

async function hub(file: unknown = says({ cwd: FOLDER })) {
  const made = new MadeUp();
  made.folder = { [FILE]: file };
  made.running = { 12: START };
  const told: unknown[] = [];
  const sources = new Sources({
    hubId: HUB,
    sources: [made.source()],
    clock: made.clock,
    onFault: (fault) => told.push(fault),
    onConversationNotRead: (fault) => told.push(fault),
  });
  sources.start();
  await made.clock.pass(0);
  const [session] = sources.sessions();
  return { made, sources, told, id: session?.id ?? '' };
}

it('gives the process and the folder of a session that runs', async () => {
  const { sources, id } = await hub();
  expect(sources.processOf(id)).toEqual({ pid: 12, startTime: START });
  expect(await sources.folderOf(id)).toBe(FOLDER);
});

it('reads the folder anew for each request, and holds nothing of it', async () => {
  const { made, sources, id } = await hub();
  const before = made.opened.length;
  await sources.folderOf(id);
  await sources.folderOf(id);
  expect(made.opened.slice(before)).toEqual([FILE, FILE]);
  made.folder = { [FILE]: says({ cwd: '/work/other' }) };
  expect(await sources.folderOf(id)).toBe('/work/other');
  // The last part of it is the project, and that is all that a session has.
  const { project, ...rest } = sources.sessions()[0];
  expect(project).toBe('shop');
  expect(JSON.stringify(rest)).not.toContain(MARK);
});

it('has neither for a session that has ended, and for an id that nobody has', async () => {
  const { made, sources, id } = await hub();
  made.folder = {};
  made.running = {};
  await made.clock.pass(1000);
  expect(sources.sessions()[0].status).toBe('ended');
  for (const its of [id, 'x']) {
    expect(sources.processOf(its)).toBeNull();
    expect(await sources.folderOf(its)).toBeNull();
  }
});

it('has no process without a start time', async () => {
  const { sources, id } = await hub(says({ procStart: undefined }));
  expect(sources.processOf(id)).toBeNull();
  expect(await sources.folderOf(id)).toBeNull();
});

it.each<[string, unknown]>([
  ['has no folder in it', says({ cwd: undefined })],
  ['has a folder that is no text', says({ cwd: 7 })],
  ['is of another process now', says({ cwd: FOLDER, procStart: LATER })],
  ['is half of one', () => `{"cwd":"${MARK}`],
  [
    'cannot be read',
    () => {
      throw new Error(MARK);
    },
  ],
])('has no folder when the file %s, and tells nobody why', async (_, file) => {
  const { made, sources, told, id } = await hub();
  made.folder = { [FILE]: file };
  expect(await sources.folderOf(id)).toBeNull();
  expect(JSON.stringify(told)).not.toContain(MARK);
});

it('has no folder from a source that is broken, or that hangs', async () => {
  const made = new MadeUp();
  made.folder = { [FILE]: says({ cwd: FOLDER }) };
  made.running = { 12: START };
  const clock: FakeClock = made.clock;
  let folder = async (): Promise<string | null> => {
    throw new Error(MARK);
  };
  const sources = new Sources({
    hubId: HUB,
    sources: [{ ...made.source(), folder: () => folder() }],
    clock,
    onFault: () => {},
  });
  sources.start();
  await clock.pass(0);
  const [{ id }] = sources.sessions();
  expect(await sources.folderOf(id)).toBeNull();
  folder = () => new Promise(() => {});
  let answer: unknown = 'none yet';
  void sources.folderOf(id).then((given) => (answer = given));
  await clock.pass(2000);
  expect(answer).toBeNull();
});

// A request of a person must not take one thread of Node after the other, or the tiles would stand still too.
it('costs only its own answer when the file hangs, and is not asked a second time meanwhile', async () => {
  const { made, sources, id } = await hub();
  made.folder = {
    ...made.folder,
    '13.json': says({ cwd: '/work/other', sessionId: 'b' }),
  };
  made.running[13] = START;
  await made.clock.pass(1000);
  const other = sources.sessions().find((one) => one.id !== id)!;
  let letGo = () => {};
  made.hangs[FILE] = new Promise<void>((resolve) => (letGo = resolve));
  let asked = 0;
  const { read } = made;
  made.read = (name, signal) => {
    if (name === FILE) asked += 1;
    return read(name, signal);
  };

  const answers: unknown[] = [];
  void sources.folderOf(id).then((folder) => answers.push(folder));
  await made.clock.pass(1000);
  expect(answers).toEqual([null]);
  const before = asked;
  // The limit of the file is over, so this one waits for nothing.
  expect(await sources.folderOf(id)).toBeNull();
  expect(asked).toBe(before);
  expect(await sources.folderOf(other.id)).toBe('/work/other');

  made.folder['13.json'] = says({ sessionId: 'b', status: 'idle' });
  await made.clock.pass(2000);
  const now = sources.sessions().find((one) => one.id === other.id)!;
  expect(now.status).not.toBe(other.status);

  delete made.hangs[FILE];
  letGo();
  await made.clock.pass(1000);
  expect(await sources.folderOf(id)).toBe(FOLDER);
});
