import * as fs from 'fs';
import { createRequire } from 'module';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { expectProtocol, runTool } from '@m-control/test-support';

/** Where a policy may block user hooks, say so instead of suggesting them. */

const TOOL_DIR = path.resolve(__dirname, '..');
const { findHookBlock } = createRequire(__filename)(
  '../lib/hook-policy.js'
) as {
  findHookBlock(places: {
    remoteCache: string;
    managedDir: string;
    registryKeys: string[];
  }): Promise<{ setting: string; source: string } | null>;
};

let sandbox: string;
const write = (file: string, content: string) => {
  const full = path.join(sandbox, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return full;
};
const run = (input: Record<string, string>) =>
  runTool(TOOL_DIR, {
    input: { providers: 'claude-code', ...input },
    workspaceRoot: sandbox,
    env: { ...process.env, HOME: sandbox, USERPROFILE: sandbox },
  });

beforeEach(() => {
  sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'hook-policy-'));
});
afterEach(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

const POLICY = JSON.stringify({ allowManagedHooksOnly: true });

describe('findHookBlock', () => {
  const find = () =>
    findHookBlock({
      remoteCache: path.join(sandbox, 'remote-settings.json'),
      managedDir: path.join(sandbox, 'managed'),
      registryKeys: [],
    });

  it('finds nothing where no policy blocks hooks', async () => {
    expect(await find()).toBeNull();
    write('managed/managed-settings.json', '{"allowManagedHooksOnly": false}');
    expect(await find()).toBeNull();
  });

  it.each([
    'remote-settings.json',
    'managed/managed-settings.json',
    'managed/managed-settings.d/10-hooks.json',
  ])('finds a policy in %s', async (file) => {
    const source = write(file, POLICY);
    expect(await find()).toEqual({ setting: 'allowManagedHooksOnly', source });
  });
});

describe('agent-status under a hook policy', { timeout: 30_000 }, () => {
  beforeEach(() => {
    write('.claude/remote-settings.json', POLICY);
  });

  it('installs hooks, but warns that they may never run', () => {
    const r = run({ setup: 'claude-hooks' });
    expectProtocol(r, 'agent-status');
    expect(
      fs.readFileSync(path.join(sandbox, '.claude/settings.json'), 'utf-8')
    ).toContain('claude-session-hook.js');
    const warnings = r.events
      .filter((e) => e.type === 'log' && e.payload.level === 'warn')
      .map((e) => String(e.payload.message));
    expect(warnings).toEqual([expect.stringContaining('may never run')]);
    expect(warnings[0]).toContain('allowManagedHooksOnly');
    expect(warnings[0]).toContain(
      path.join(sandbox, '.claude', 'remote-settings.json')
    );
    expect(r.stdout).not.toContain('no policy that blocks hooks was found');
  });

  it('still removes hooks', () => {
    expectProtocol(run({ setup: 'remove-claude-hooks' }), 'agent-status');
  });

  it('does not suggest hooks when it has to guess from logs', () => {
    write('.claude/projects/demo/abcdef12.jsonl', '{"type":"user"}\n');
    const r = run({});
    expectProtocol(r, 'agent-status');
    expect(r.stdout).toContain('may block user hooks');
    expect(r.stdout).not.toContain('setup=claude-hooks');
  });
});
