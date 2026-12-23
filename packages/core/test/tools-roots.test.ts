import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveToolsRoots } from '../src/config';
import { discoverTools } from '../src/discovery';
import { uniqueRoots } from '../src/tools-roots';

/**
 * One directory written in two ways must count as one tools root. Two roots
 * for the same directory make every tool in it a "duplicate", which every mctl
 * command then warns about.
 */

describe('uniqueRoots on Windows paths', () => {
  const windows = (...roots: string[]) => uniqueRoots(roots, 'win32');

  it.each([
    ['slash style', 'C:/x/tools'],
    ['a trailing slash', 'C:\\x\\tools\\'],
    ['drive-letter case', 'c:\\x\\tools'],
    ['folder-name case', 'C:\\X\\Tools'],
    ['all of them at once', 'c:/X/tools/'],
  ])('ignores %s', (_what, spelling) => {
    expect(windows('C:\\x\\tools', spelling)).toEqual(['C:\\x\\tools']);
  });

  it('keeps the first spelling and the order', () => {
    expect(
      windows('c:/x/tools/', 'D:\\other', 'C:\\x\\tools', 'd:/OTHER', 'E:\\z')
    ).toEqual(['c:\\x\\tools', 'D:\\other', 'E:\\z']);
  });

  it('keeps different directories apart', () => {
    const roots = ['C:\\x\\tools', 'D:\\x\\tools', 'C:\\x\\tools2', 'C:\\x'];
    expect(windows(...roots)).toEqual(roots);
  });
});

describe('uniqueRoots elsewhere', () => {
  it('ignores a trailing slash but not case', () => {
    expect(uniqueRoots(['/x/tools/', '/x/tools', '/x/Tools'], 'linux')).toEqual(
      ['/x/tools', '/x/Tools']
    );
  });
});

describe('a config that already holds both spellings', () => {
  let sandbox: string;

  beforeEach(() => {
    vi.stubEnv('M_CONTROL_TOOLS_ROOT', '');
    sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-roots-'));
    const tool = path.join(sandbox, 'tools', 'test', 'probe');
    fs.mkdirSync(tool, { recursive: true });
    fs.writeFileSync(
      path.join(tool, 'manifest.json'),
      JSON.stringify({
        manifestVersion: 1,
        id: 'probe',
        version: '0.1.0',
        name: 'Probe',
        description: 'Found once',
        runtime: 'node',
        entry: 'index.js',
      })
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  function discoverWith(toolsRoots: string[]) {
    return discoverTools(
      resolveToolsRoots({ configVersion: 1, tools: {}, paths: { toolsRoots } })
    );
  }

  it('finds each tool once, with a trailing slash', () => {
    const root = path.join(sandbox, 'tools');
    const result = discoverWith([`${root}/`, root]);
    expect(result.errors).toEqual([]);
    expect(result.tools.map((t) => t.manifest.id)).toEqual(['probe']);
  });

  it.runIf(process.platform === 'win32')(
    'finds each tool once on Windows: c:/…/tools/ and C:\\…\\tools',
    () => {
      const native = path.join(sandbox, 'tools');
      const upper = native[0].toUpperCase() + native.slice(1);
      const lower =
        native[0].toLowerCase() + native.slice(1).replaceAll('\\', '/') + '/';
      expect(lower).toMatch(/^[a-z]:\/.*\/tools\/$/);
      expect(upper).toMatch(/^[A-Z]:\\.*\\tools$/);

      const result = discoverWith([lower, upper]);
      expect(result.errors).toEqual([]);
      expect(result.tools.map((t) => t.manifest.id)).toEqual(['probe']);
    }
  );
});
