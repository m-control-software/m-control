import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectProtocol, runTool } from '@m-control/test-support';

/**
 * The config holds tokens, and one may be in the wrong place. A folder key with
 * a value of the wrong type must fail its own source, with the type and never
 * the value, and must not make the tool scan the default folder instead.
 */

const TOOL_DIR = path.resolve(__dirname, '..');
const FAKE_TOKEN = 'fake-token-1234567890';

const SOURCES = [
  { provider: 'claude-code', key: 'claudeProjectsDir' },
  { provider: 'codex', key: 'codexSessionsDir' },
  { provider: 'cursor-ide', key: 'cursorIdeDir' },
];

let sandbox: string;

function run(config: Record<string, unknown>) {
  const r = runTool(TOOL_DIR, {
    config: {
      'agent-status.claudeProjectsDir': path.join(sandbox, 'claude'),
      'agent-status.codexSessionsDir': path.join(sandbox, 'codex'),
      'agent-status.cursorIdeDir': path.join(sandbox, 'cursor'),
      ...config,
    },
    // debug=true prints the folder of cursor-ide too.
    input: { debug: 'true' },
    workspaceRoot: sandbox,
    env: {
      ...process.env,
      HOME: sandbox,
      USERPROFILE: sandbox,
      APPDATA: sandbox, // where Cursor is by default on Windows
    },
  });
  expectProtocol(r, 'agent-status');
  const providers = r.result?.providers as Array<Record<string, unknown>>;
  return {
    output: r.stdout + r.stderr,
    provider: (id: string) => providers.find((p) => p.id === id),
  };
}

/** One recent session log each for Claude Code and Codex. */
function writeSessions(): void {
  const log = JSON.stringify({ cwd: '/work/demo', type: 'user' }) + '\n';
  for (const dir of ['claude/proj', 'codex/2026/01/01']) {
    fs.mkdirSync(path.join(sandbox, dir), { recursive: true });
    fs.writeFileSync(path.join(sandbox, dir, 'abcdef1234.jsonl'), log);
  }
  fs.mkdirSync(path.join(sandbox, 'cursor'));
}

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'agent-status-types-'));
  writeSessions();
});

afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

// The time limit: see protocol.int.test.ts.
describe('agent-status folder keys', { timeout: 30_000 }, () => {
  describe.each(SOURCES)('$key', ({ provider, key }) => {
    it.each<[string, unknown, string]>([
      ['an array', [FAKE_TOKEN], 'an array'],
      ['an object', { token: FAKE_TOKEN }, 'an object'],
      ['a number', 4242424242, 'a number'],
      ['false', false, 'a boolean'],
    ])('fails only its own source when it is %s', (_what, value, type) => {
      const r = run({ [`agent-status.${key}`]: value });

      expect(r.provider(provider)).toMatchObject({
        ok: false,
        failed: true,
        reason:
          `tools.agent-status.${key} must be a path string, but it is ` +
          `${type}. Fix it in ~/.m-control/config.json, or in ` +
          '.m-control/config.json of the folder you run mctl from.',
      });
      expect(r.output).not.toMatch(/fake-token|4242424242/);

      for (const other of SOURCES.filter((s) => s.provider !== provider)) {
        expect(r.provider(other.provider)).toMatchObject({ ok: true });
      }
    });
  });

  it('fails Claude Code also when it has session files', () => {
    fs.mkdirSync(path.join(sandbox, '.claude', 'sessions'), {
      recursive: true,
    });
    const r = run({ 'agent-status.claudeProjectsDir': [FAKE_TOKEN] });
    expect(r.provider('claude-code')).toMatchObject({ failed: true });
    expect(r.output).not.toContain(FAKE_TOKEN);
  });

  it.each([null, ''])('takes %j for a key that is not set', (value) => {
    const r = run(
      Object.fromEntries(
        SOURCES.map(({ key }) => [`agent-status.${key}`, value])
      )
    );
    for (const { provider } of SOURCES) {
      expect(r.provider(provider)).not.toHaveProperty('failed');
    }
  });
});
