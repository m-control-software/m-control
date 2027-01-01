import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/** The Claude Code hooks in .claude/hooks must never break an agent's turn. */

const HOOKS = path.resolve(__dirname, '..', '.claude', 'hooks');

function hook(name: string, stdin: string, env: NodeJS.ProcessEnv = {}) {
  return spawnSync(process.execPath, [path.join(HOOKS, name)], {
    input: stdin,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

describe('format-edited-file', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'format-hook-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('formats an edited TypeScript file', () => {
    const file = path.join(dir, 'a.ts');
    fs.writeFileSync(file, 'const  a={b:1}\n');
    const r = hook(
      'format-edited-file.mjs',
      JSON.stringify({ tool_input: { file_path: file } })
    );
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readFileSync(file, 'utf-8')).toBe('const a = { b: 1 };\n');
  });

  it('accepts the Cursor afterFileEdit payload too', () => {
    const file = path.join(dir, 'b.js');
    fs.writeFileSync(file, 'var  b=[1,2]\n');
    const r = hook(
      'format-edited-file.mjs',
      JSON.stringify({
        hook_event_name: 'afterFileEdit',
        file_path: file,
        edits: [],
        workspace_roots: [dir],
      })
    );
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readFileSync(file, 'utf-8')).toBe('var b = [1, 2];\n');
  });

  it('reads a payload that starts with a BOM', () => {
    const file = path.join(dir, 'c.ts');
    fs.writeFileSync(file, 'const  a={b:1}\n');
    const r = hook(
      'format-edited-file.mjs',
      `\uFEFF${JSON.stringify({ file_path: file })}`
    );
    expect(r.status, r.stderr).toBe(0);
    expect(fs.readFileSync(file, 'utf-8')).toBe('const a = { b: 1 };\n');
  });

  it.each([
    ['a non-code file', 'notes.md', '#  keep   as is\n'],
    [
      'a file under node_modules',
      path.join('node_modules', 'x.js'),
      'var  x=1\n',
    ],
  ])('leaves %s untouched', (_label, rel, content) => {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    const r = hook(
      'format-edited-file.mjs',
      JSON.stringify({ tool_input: { file_path: file } })
    );
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(fs.readFileSync(file, 'utf-8')).toBe(content);
  });

  it('exits 0 on input it does not understand, or a file it cannot parse', () => {
    // V8 quotes its input in a parse error: the marker must not come back.
    for (const payload of ['MARKER not json', 'null', '7', '"MARKER"']) {
      const unread = hook('format-edited-file.mjs', payload);
      expect(unread.status, unread.stderr).toBe(0);
      expect(unread.stderr, payload).toBe(
        'format hook: could not read the payload, so no file was formatted\n'
      );
      expect(unread.stdout).toBe('');
    }
    const file = path.join(dir, 'broken.ts');
    fs.writeFileSync(file, 'const = ;\n');
    const r = hook(
      'format-edited-file.mjs',
      JSON.stringify({ tool_input: { file_path: file } })
    );
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('could not format');
    expect(fs.readFileSync(file, 'utf-8')).toBe('const = ;\n');
  });
});

describe('session-start', () => {
  it('does nothing outside a cloud session', () => {
    const r = hook('session-start.mjs', '', { CLAUDE_CODE_REMOTE: '' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  describe('when node is older than .nvmrc', () => {
    let root: string;
    let envFile: string;

    // A copy in a repo of its own that asks for a Node nobody has.
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'session-hook-'));
      envFile = path.join(root, 'env');
      fs.mkdirSync(path.join(root, '.claude', 'hooks'), { recursive: true });
      fs.copyFileSync(
        path.join(HOOKS, 'session-start.mjs'),
        path.join(root, '.claude', 'hooks', 'session-start.mjs')
      );
      fs.writeFileSync(path.join(root, '.nvmrc'), '999\n');
    });

    afterEach(() => {
      fs.rmSync(root, { recursive: true, force: true });
    });

    /** Runs the copy, with `opt` in the place of /opt. */
    const start = (opt: string, env: NodeJS.ProcessEnv = {}) =>
      spawnSync(
        process.execPath,
        [path.join(root, '.claude', 'hooks', 'session-start.mjs'), opt],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            CLAUDE_CODE_REMOTE: 'true',
            CLAUDE_ENV_FILE: envFile,
            ...env,
          },
        }
      );

    it('says in one line what is missing, and installs nothing', () => {
      const r = start(path.join(root, 'opt'));
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout.trimEnd().split('\n')).toHaveLength(1);
      expect(r.stdout).toContain('Node 999');
      expect(r.stdout).toContain(process.version);
      expect(r.stdout).toContain(path.join(root, 'opt', 'node999', 'bin'));
      expect(fs.existsSync(envFile)).toBe(false);
    });

    // Cloud sessions run on Linux; the stand-ins are shell scripts.
    describe.skipIf(process.platform === 'win32')('and /opt has it', () => {
      let bin: string;

      beforeEach(() => {
        bin = path.join(root, 'opt', 'node999', 'bin');
        const other = path.join(root, 'other');
        fs.mkdirSync(bin, { recursive: true });
        fs.mkdirSync(other);
        const script = (file: string, body: string) =>
          fs.writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
        script(path.join(bin, 'node'), 'echo v999.0.0');
        // Like the cloud image: pnpm is not next to the newer node.
        script(
          path.join(other, 'pnpm'),
          `echo "$(node --version) $*" >> "${root}/pnpm.log"`
        );
      });

      const PATH = () => `${path.join(root, 'other')}:${process.env.PATH}`;

      it('installs with it and puts it first in PATH for the session', () => {
        fs.writeFileSync(envFile, 'export KEPT=1\n');
        const r = start(path.join(root, 'opt'), { PATH: PATH() });
        expect(r.status, r.stderr).toBe(0);
        expect(r.stdout.trimEnd().split('\n')).toHaveLength(1);
        expect(fs.readFileSync(path.join(root, 'pnpm.log'), 'utf-8')).toBe(
          'v999.0.0 install --frozen-lockfile\n' +
            'v999.0.0 --filter @m-control/core --filter @m-control/contracts --filter @m-control/agents build\n'
        );
        const later = spawnSync(
          'sh',
          ['-c', `. "${envFile}"; echo "$KEPT $(node --version)"`],
          { encoding: 'utf8' }
        );
        expect(later.stdout).toBe('1 v999.0.0\n');
      });

      it('asks for the PATH when the session cannot take it', () => {
        const r = start(path.join(root, 'opt'), {
          PATH: PATH(),
          CLAUDE_ENV_FILE: '',
        });
        expect(r.status, r.stderr).toBe(0);
        expect(r.stdout.trimEnd().split('\n')).toHaveLength(1);
        expect(r.stdout).toContain(`Put ${bin} first in PATH`);
      });
    });
  });
});
