import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  expectProtocol,
  runTool,
  RunToolOptions,
  runToolWithSlowReader,
} from '@m-control/test-support';

/**
 * What agent-status makes of the answers of Cursor and GitHub. "Nothing waiting"
 * must mean that the service said so. fixtures/fake-fetch.js takes the place of
 * fetch: nothing here reaches a real service.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const CURSOR = 'api.cursor.com';
const GITHUB = 'api.github.com';

/** Both sources, each with one good entry. */
const cursorEntry = { id: 'bc-1', name: 'Fix the login', status: 'RUNNING' };
const githubEntry = {
  id: 1,
  number: 7,
  title: 'Add a cache',
  draft: true,
  repository_url: 'https://api.github.com/repos/o/r',
};
const GOOD = {
  [CURSOR]: JSON.stringify({ agents: [cursorEntry] }),
  [GITHUB]: JSON.stringify({ items: [githubEntry] }),
};

const SOURCES = [
  { id: 'cursor', other: 'copilot', host: CURSOR, list: 'agents' },
  { id: 'copilot', other: 'cursor', host: GITHUB, list: 'items' },
];

let sandbox: string;

function options(answers: Record<string, string>): RunToolOptions {
  // NODE_OPTIONS takes a backslash for an escape character.
  const fakeFetch = path
    .join(__dirname, 'fixtures', 'fake-fetch.js')
    .replaceAll('\\', '/');
  // Not in the environment: Windows limits its size.
  const file = path.join(sandbox, 'answers.json');
  fs.writeFileSync(file, JSON.stringify({ ...GOOD, ...answers }));
  return {
    config: {
      'agent-status.cursorApiKey': 'a',
      'agent-status.githubToken': 'b',
      'agent-status.githubOwners': 'o',
    },
    input: { providers: 'cursor,copilot' },
    workspaceRoot: sandbox,
    env: {
      ...process.env,
      HOME: sandbox,
      USERPROFILE: sandbox,
      NODE_OPTIONS: `--require "${fakeFetch}"`,
      FAKE_FETCH: 'answers',
      FAKE_ANSWERS: file,
      FAKE_FETCH_LOG: path.join(sandbox, 'requests.ndjson'),
    },
  };
}

type Entry = Record<string, unknown>;

function run(answers: Record<string, string>) {
  const r = runTool(TOOL_DIR, options(answers));
  expectProtocol(r, 'agent-status');
  const providers = r.result?.providers as Entry[];
  const agents = r.result?.agents as Entry[];
  return {
    output: r.stdout + r.stderr,
    provider: (id: string) => providers.find((p) => p.id === id),
    agents: (id: string) => agents.filter((a) => a.provider === id),
  };
}

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-status-answers-'));
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe.each(SOURCES)('$id', { timeout: 30_000 }, (source) => {
  const { id, other, host, list } = source;

  it.each([
    ['a text', '"MARKER"'],
    ['a number', '42'],
    ['null', 'null'],
    ['an object without the list', '{"message":"MARKER"}'],
    ['a text in place of the list', `{"${list}":"MARKER"}`],
    ['null in place of the list', `{"${list}":null}`],
    ['an entry that is a text', `{"${list}":["MARKER"]}`],
    ['an entry that is null', `{"${list}":[null]}`],
    ['an entry that is a list', `{"${list}":[["MARKER"]]}`],
  ])('is a failed source when the answer is %s', (_what, answer) => {
    const r = run({ [host]: answer });
    expect(r.provider(id)).toEqual({
      id,
      ok: false,
      failed: true,
      reason: expect.stringMatching(
        /API error: the answer does not have the form that the API promises$/
      ),
      count: 0,
    });
    expect(r.output).not.toContain('MARKER');
    expect(r.provider(other)).toEqual({ id: other, ok: true, count: 1 });
  });

  it('is not failed when the list is empty', () => {
    const r = run({ [host]: `{"${list}":[]}` });
    expect(r.provider(id)).toEqual({ id, ok: true, count: 0 });
  });

  // An object like this throws when it is put into a text.
  it.each<{ odd: unknown }>([
    { odd: { toString: 1 } },
    { odd: { a: 1 } },
    { odd: ['a'] },
    { odd: 7 },
    { odd: true },
    { odd: null },
    { odd: '' },
  ])('shows an entry with the name $odd under a general title', ({ odd }) => {
    const answers = {
      [CURSOR]: JSON.stringify({
        agents: [cursorEntry, { ...cursorEntry, name: odd }],
      }),
      [GITHUB]: JSON.stringify({
        items: [githubEntry, { ...githubEntry, id: 2, title: odd }],
      }),
    };
    const r = run(answers);
    expect(r.provider(id)).toEqual({ id, ok: true, count: 2 });
    expect(r.agents(id).map((a) => a.title)).toEqual(
      id === 'cursor'
        ? ['Fix the login', 'background agent']
        : ['Add a cache', 'pull request']
    );
  });

  it('is not failed by an entry in which every field is odd', () => {
    const odd = { toString: 1 };
    const keys = [
      ...['id', 'name', 'summary', 'status', 'updatedAt', 'createdAt', 'url'],
      ...['number', 'title', 'updated_at', 'html_url', 'repository_url'],
      ...['source', 'target'],
    ];
    const entry = Object.fromEntries(keys.map((key) => [key, odd]));
    const r = run({ [host]: JSON.stringify({ [list]: [entry] }) });
    expect(r.provider(id)).toEqual({ id, ok: true, count: 1 });
  });
});

it('keeps two pull requests apart that have no id', () => {
  const entry = { ...githubEntry, id: undefined };
  const r = run({
    [GITHUB]: JSON.stringify({ items: [entry, { ...entry, number: 8 }] }),
  });
  expect(r.agents('copilot').map((a) => a.id)).toEqual(['o/r#7', 'o/r#8']);
}, 30_000);

it('loses nothing of a large result when the reader is slow', async () => {
  const name = 'x'.repeat(1_000_000);
  const r = await runToolWithSlowReader(
    TOOL_DIR,
    options({
      [CURSOR]: JSON.stringify({ agents: [{ ...cursorEntry, name }] }),
    })
  );
  expectProtocol(r, 'agent-status');
  expect((r.result?.agents as Entry[])[0].title).toBe(name);
}, 30_000);

it('loses nothing of a large error when the reader is slow', async () => {
  const providers = 'x'.repeat(1_000_000);
  const r = await runToolWithSlowReader(TOOL_DIR, {
    ...options({}),
    input: { providers },
  });
  expectProtocol(r, 'agent-status');
  expect(r.error).toMatchObject({ code: 'BAD_INPUT' });
  expect(r.error?.message).toContain(providers);
  expect(r.status).toBe(1);
}, 30_000);
