import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectProtocol, runTool } from '@m-control/test-support';

/**
 * The output of a tool ends up in terminals, logs and agent transcripts, so a
 * token must never be in it, whatever is wrong with the token, the config or
 * the request. fixtures/fake-fetch.js takes the place of fetch: nothing here
 * reaches a real service.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const FAKE_TOKEN = 'fake-token-1234567890';
/** Any part of it: errors shorten what they quote. */
const TOKEN_PARTS = /fake|token-1|567890|4242424242/;
const FIX_IT =
  'Fix it in ~/.m-control/config.json, or in .m-control/config.json of the ' +
  'folder you run mctl from.';

const TOKENS = [
  { provider: 'cursor', key: 'cursorApiKey', other: 'copilot' },
  { provider: 'copilot', key: 'githubToken', other: 'cursor' },
];

let sandbox: string;
let requestLog: string;

function env(ending: string): NodeJS.ProcessEnv {
  // NODE_OPTIONS takes a backslash for an escape character.
  const fakeFetch = path
    .join(__dirname, 'fixtures', 'fake-fetch.js')
    .replaceAll('\\', '/');
  return {
    ...process.env,
    HOME: sandbox,
    USERPROFILE: sandbox,
    APPDATA: sandbox,
    NODE_OPTIONS: `--require "${fakeFetch}"`,
    FAKE_FETCH: ending,
    FAKE_FETCH_LOG: requestLog,
  };
}

/** What would have been sent. */
function requests(): Array<{ url: string; authorization: string }> {
  if (!fs.existsSync(requestLog)) return [];
  const lines = fs.readFileSync(requestLog, 'utf-8').trim().split('\n');
  return lines.map((line) => JSON.parse(line));
}

function run(
  config: Record<string, unknown>,
  { ending = 'ok', providers = 'cursor,copilot' } = {}
) {
  const r = runTool(TOOL_DIR, {
    config: Object.fromEntries(
      Object.entries(config).map(([k, v]) => [`agent-status.${k}`, v])
    ),
    input: { providers, debug: 'true' },
    workspaceRoot: sandbox,
    env: env(ending),
  });
  expectProtocol(r, 'agent-status');
  const reported = r.result?.providers as Array<Record<string, unknown>>;
  return {
    // Every event is a line of stdout.
    output: r.stdout + r.stderr,
    stderr: r.stderr,
    provider: (id: string) => reported.find((p) => p.id === id),
  };
}

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-status-tokens-'));
  requestLog = path.join(sandbox, 'requests.ndjson');
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe.each(TOKENS)('$key', { timeout: 30_000 }, (t) => {
  const { provider, key, other } = t;
  const otherKey = TOKENS.find((o) => o.provider === other)!.key;

  it.each([
    ['a line feed', 'fake-token-12345\n67890'],
    ['a Windows line break', 'fake-token-12345\r\n67890'],
    ['a null byte', 'fake-token-12345\u000067890'],
    ['a control character', 'fake-token-12345\u000167890'],
    ['a delete character', 'fake-token-12345\u007f67890'],
    ['a letter above U+00FF', 'fake-token-12345\u014267890'],
    ['a line break between spaces', '  fake-token-12345 \n 67890  '],
  ])('fails its own source before a request with %s', (_what, token) => {
    const r = run({ [key]: token, [otherKey]: 'other' });

    expect(r.provider(provider)).toMatchObject({
      ok: false,
      failed: true,
      reason:
        `tools.agent-status.${key} holds a line break or another character ` +
        `that is not allowed in a token. Copy the token again. ${FIX_IT}`,
    });
    expect(r.output).not.toMatch(TOKEN_PARTS);
    expect(r.stderr).toBe('');

    expect(r.provider(other)).toMatchObject({ ok: true });
    expect(requests().map((q) => q.authorization)).not.toHaveLength(0);
    for (const q of requests()) expect(q.authorization).toBe('Bearer other');
  });

  it.each([
    ['spaces', ` ${FAKE_TOKEN}  `],
    ['a line feed at the end', `${FAKE_TOKEN}\n`],
    ['a Windows line break at the end', `${FAKE_TOKEN}\r\n`],
    ['a tab and a line feed at both ends', `\n\t${FAKE_TOKEN}\t\n`],
  ])('is sent without %s', (_what, token) => {
    const r = run({ [key]: token }, { providers: provider });
    expect(r.provider(provider)).toMatchObject({ ok: true });
    expect(requests()[0].authorization).toBe(`Bearer ${FAKE_TOKEN}`);
    expect(r.output).not.toMatch(TOKEN_PARTS);
  });

  it.each<[string, unknown, string]>([
    ['an array', [FAKE_TOKEN], 'an array'],
    ['an object', { token: FAKE_TOKEN }, 'an object'],
    ['a nested object', { a: { b: [FAKE_TOKEN] } }, 'an object'],
    ['a number', 4242424242, 'a number'],
    ['0', 0, 'a number'],
    ['false', false, 'a boolean'],
  ])('fails its own source before a request as %s', (_what, value, type) => {
    const r = run({ [key]: value, [otherKey]: 'other' });
    expect(r.provider(provider)).toMatchObject({
      ok: false,
      failed: true,
      reason: `tools.agent-status.${key} must be a string, but it is ${type}. ${FIX_IT}`,
    });
    expect(r.output).not.toMatch(TOKEN_PARTS);
    expect(r.stderr).toBe('');
    expect(r.provider(other)).toMatchObject({ ok: true });
    for (const q of requests()) expect(q.authorization).toBe('Bearer other');
  });

  it.each([null, '', ' \n'])('takes %j for a key that is not set', (value) => {
    const r = run({ [key]: value }, { providers: provider });
    expect(r.provider(provider)).toEqual({
      id: provider,
      ok: false,
      reason: `${key} not configured — skipped`,
      count: 0,
    });
    expect(requests()).toEqual([]);
  });

  it.each([
    ['quotes-token', /error: the request failed$/],
    ['not-json', /error: the answer is not valid JSON$/],
    ['unreachable', /error: the request failed \(ECONNREFUSED\)$/],
    ['timeout', /error: no answer within 10 s$/],
    ['http-401', /returned HTTP 401/],
  ])('is not in the reason when the request ends in %s', (ending, reason) => {
    const r = run({ [key]: FAKE_TOKEN }, { ending, providers: provider });
    expect(r.provider(provider)).toMatchObject({
      failed: true,
      reason: expect.stringMatching(reason),
    });
    expect(requests()).toHaveLength(1);
    expect(r.output).not.toMatch(TOKEN_PARTS);
    expect(r.stderr).toBe('');
  });
});

it('a token that looks like an error code is not in the reason', () => {
  const token = 'FAKE_TOKEN_OF_CAPITALS';
  const r = run(
    { cursorApiKey: token },
    { ending: 'quotes-token', providers: 'cursor' }
  );
  expect(r.provider('cursor')).toMatchObject({
    reason: 'Cursor API error: the request failed',
  });
  expect(r.output).not.toContain('CAPITALS');
}, 30_000);

describe('githubOwners', { timeout: 30_000 }, () => {
  it.each<[string, unknown, string]>([
    ['an array', [FAKE_TOKEN], 'an array'],
    ['an object', { token: FAKE_TOKEN }, 'an object'],
    ['a nested object', { a: { b: [FAKE_TOKEN] } }, 'an object'],
    ['a number', 4242424242, 'a number'],
    ['false', false, 'a boolean'],
  ])('fails its source before a request as %s', (_what, value, type) => {
    const r = run({
      githubToken: 'other',
      githubOwners: value,
      cursorApiKey: 'other',
    });
    expect(r.provider('copilot')).toMatchObject({
      ok: false,
      failed: true,
      reason:
        'tools.agent-status.githubOwners must be a string such as ' +
        `"org-a,org-b", but it is ${type}. ${FIX_IT}`,
    });
    expect(r.output).not.toMatch(TOKEN_PARTS);
    expect(r.stderr).toBe('');
    expect(r.provider('cursor')).toMatchObject({ ok: true });
    for (const q of requests()) expect(q.url).not.toContain('api.github.com');
  });

  it.each([null, ''])('takes %j for a key that is not set', (value) => {
    const r = run({ githubToken: 'other', githubOwners: value });
    expect(r.provider('copilot')).toMatchObject({ ok: true });
    expect(decodeURIComponent(requests()[0].url)).toContain('involves:@me');
  });

  it('is named by position, not by value, when GitHub refuses it', () => {
    const r = run(
      { githubToken: 'other', githubOwners: `${FAKE_TOKEN}, org-b` },
      { ending: 'http-401', providers: 'copilot' }
    );
    expect(r.provider('copilot')).toMatchObject({
      failed: true,
      reason:
        'GitHub API error: api.github.com returned HTTP 401 for entry 1 of githubOwners',
    });
    expect(r.output).not.toMatch(TOKEN_PARTS);
  });
});

// cursor-ide runs in a child process, which gets the whole config.
describe('the child process', { timeout: 30_000 }, () => {
  function scanInChild(provider: string, stdin: string) {
    const r = spawnSync(
      process.execPath,
      [path.join(TOOL_DIR, 'index.js'), '--scan-provider', provider],
      { input: stdin, encoding: 'utf8', env: env('ok') }
    );
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  }

  it.each<[string, string, unknown]>([
    ['cursor', 'cursorApiKey', 'fake-token-12345\n67890'],
    ['cursor', 'cursorApiKey', [FAKE_TOKEN]],
    ['copilot', 'githubToken', { token: FAKE_TOKEN }],
    ['cursor-ide', 'cursorIdeDir', [FAKE_TOKEN]],
  ])('checks the keys of %s too: %s', (provider, key, value) => {
    const request = {
      config: { [`agent-status.${key}`]: value },
      opts: { httpTimeoutMs: 1_000 },
      sys: { procs: [] },
    };
    const r = scanInChild(provider, JSON.stringify(request));
    expect(r).toMatchObject({ status: 0, stderr: '' });
    expect(JSON.parse(r.stdout).payload).toMatchObject({
      provider,
      failed: true,
      reason: expect.stringContaining(`tools.agent-status.${key} `),
    });
    expect(r.stdout).not.toMatch(TOKEN_PARTS);
    expect(requests()).toEqual([]);
  });

  it('does not quote a request it cannot parse', () => {
    const r = scanInChild('cursor-ide', `{"config":${FAKE_TOKEN}}`);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('not valid JSON');
    expect(r.stdout + r.stderr).not.toMatch(TOKEN_PARTS);
  });
});

describe('text that is not valid JSON', { timeout: 30_000 }, () => {
  it('is not quoted when it is the request', () => {
    const r = runTool(TOOL_DIR, {
      stdin: `{"context":{"config":${FAKE_TOKEN}}}`,
      env: env('ok'),
    });
    expectProtocol(r, 'agent-status');
    expect(r.error).toMatchObject({ code: 'INVALID_REQUEST' });
    expect(r.stdout + r.stderr).not.toMatch(TOKEN_PARTS);
  });

  it("is not quoted when it is Claude Code's settings", () => {
    // Its `env` block is a place for API keys.
    const settings = path.join(sandbox, '.claude', 'settings.json');
    fs.mkdirSync(path.dirname(settings));
    fs.writeFileSync(settings, `{"env":{\n"KEY":${FAKE_TOKEN}}}`);
    const app = path.join(sandbox, '.m-control', 'app');
    fs.mkdirSync(app, { recursive: true });
    fs.writeFileSync(path.join(app, 'launch.js'), '');
    const r = runTool(TOOL_DIR, {
      input: { setup: 'claude-hooks' },
      env: env('ok'),
    });
    expectProtocol(r, 'agent-status');
    expect(r.error).toMatchObject({ code: 'SETTINGS_UNREADABLE' });
    expect(r.error?.message).toContain(settings);
    expect(r.error?.message).toContain('not valid JSON');
    expect(r.stdout + r.stderr).not.toMatch(TOKEN_PARTS);
  });
});
