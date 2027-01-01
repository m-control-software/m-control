import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { discoverTools } from '../src/discovery';

function writeManifest(dir: string, manifest: unknown): void {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'manifest.json'),
    typeof manifest === 'string' ? manifest : JSON.stringify(manifest, null, 2)
  );
}

function validManifest(id: string): Record<string, unknown> {
  return {
    manifestVersion: 1,
    id,
    version: '0.1.0',
    name: id,
    description: `${id} description`,
    runtime: 'node',
    entry: 'index.js',
  };
}

describe('discoverTools', () => {
  let root: string;

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-discovery-'));
  });

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('returns empty result for a missing root', () => {
    const result = discoverTools(path.join(root, 'does-not-exist'));
    expect(result.tools).toEqual([]);
    expect(result.errors).toEqual([]);
  });

  it('skips a root that is a file, names it, and goes on with the others', () => {
    const file = path.join(root, 'notes.txt');
    fs.writeFileSync(file, '');
    writeManifest(path.join(root, 'tools', 'ok'), validManifest('ok-tool'));

    const result = discoverTools([file, path.join(root, 'tools')]);
    expect(result.tools.map((t) => t.manifest.id)).toEqual(['ok-tool']);
    expect(result.errors).toEqual([
      { file, error: expect.stringContaining('not a directory') },
    ]);
  });

  it('discovers valid manifests recursively and sorts by id', () => {
    writeManifest(path.join(root, 'cat-a', 'tool-b'), validManifest('tool-b'));
    writeManifest(path.join(root, 'cat-b', 'tool-a'), validManifest('tool-a'));

    const result = discoverTools(root);
    expect(result.tools.map((t) => t.manifest.id)).toEqual([
      'tool-a',
      'tool-b',
    ]);
    expect(result.errors).toEqual([]);
    expect(result.tools[0].entryPath).toBe(
      path.join(root, 'cat-b', 'tool-a', 'index.js')
    );
  });

  it("never descends into a tool's own directory", () => {
    // e.g. a Chrome extension shipped inside a tool (chrome-bridge/extension/)
    writeManifest(path.join(root, 'cat', 'tool'), validManifest('tool'));
    writeManifest(path.join(root, 'cat', 'tool', 'extension'), {
      manifest_version: 3,
      name: 'not a tool',
    });
    writeManifest(
      path.join(root, 'cat', 'tool', 'nested', 'deeper'),
      validManifest('nested-tool')
    );

    const result = discoverTools(root);
    expect(result.tools.map((t) => t.manifest.id)).toEqual(['tool']);
    expect(result.errors).toEqual([]);
  });

  it('treats a directory with an invalid manifest as a tool too', () => {
    writeManifest(path.join(root, 'broken'), '{ not json');
    writeManifest(path.join(root, 'broken', 'sub'), validManifest('inside'));

    const result = discoverTools(root);
    expect(result.tools).toEqual([]);
    expect(result.errors).toHaveLength(1);
  });

  it('collects invalid manifests as non-fatal errors', () => {
    writeManifest(path.join(root, 'ok'), validManifest('ok-tool'));
    writeManifest(path.join(root, 'bad-json'), '{ not json');
    writeManifest(path.join(root, 'bad-version'), {
      ...validManifest('bad-version-tool'),
      manifestVersion: 99,
    });
    writeManifest(path.join(root, 'bad-runtime'), {
      ...validManifest('bad-runtime-tool'),
      runtime: 'cobol',
    });
    writeManifest(path.join(root, 'bad-id'), validManifest('Not_Kebab'));

    const result = discoverTools(root);
    expect(result.tools.map((t) => t.manifest.id)).toEqual(['ok-tool']);
    expect(result.errors).toHaveLength(4);
  });

  // Windows PowerShell 5.1 writes one with `Set-Content -Encoding UTF8`.
  it('reads a manifest with a byte order mark like one without', () => {
    const manifest = validManifest('marked');
    writeManifest(path.join(root, 'plain'), manifest);
    writeManifest(
      path.join(root, 'marked'),
      '\uFEFF' + JSON.stringify(manifest)
    );

    const plain = discoverTools(path.join(root, 'plain'));
    const marked = discoverTools(path.join(root, 'marked'));
    expect(marked.errors).toEqual([]);
    expect(marked.tools.map((t) => t.manifest)).toEqual(
      plain.tools.map((t) => t.manifest)
    );
  });

  it('names the real fault of a manifest with a byte order mark', () => {
    const manifest = validManifest('marked');
    delete manifest.description;
    writeManifest(
      path.join(root, 'marked'),
      '\uFEFF' + JSON.stringify(manifest)
    );

    const result = discoverTools(root);
    expect(result.tools).toEqual([]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].error).toContain('description');
    expect(result.errors[0].error).not.toContain('JSON');
  });

  it('rejects config key lists that are not arrays of strings', () => {
    // A bare string would be iterated character by character by
    // extractToolConfig rather than failing, so the shape is checked.
    writeManifest(path.join(root, 'str'), {
      ...validManifest('str-tool'),
      requiredConfig: 'azdo.token',
    });
    writeManifest(path.join(root, 'mixed'), {
      ...validManifest('mixed-tool'),
      optionalConfig: ['fine.key', 7],
    });
    writeManifest(path.join(root, 'good'), {
      ...validManifest('good-tool'),
      requiredConfig: ['a.b'],
      optionalConfig: ['c.d'],
    });

    const result = discoverTools(root);
    expect(result.tools.map((t) => t.manifest.id)).toEqual(['good-tool']);
    expect(result.errors).toHaveLength(2);
  });

  it('keeps manifests that declare neither config list', () => {
    writeManifest(path.join(root, 'plain'), validManifest('plain-tool'));

    const result = discoverTools(root);
    expect(result.errors).toHaveLength(0);
    expect(result.tools[0].manifest.optionalConfig).toBeUndefined();
  });

  it('scans multiple roots and reports duplicate ids (first root wins)', () => {
    const rootB = fs.mkdtempSync(path.join(os.tmpdir(), 'mctl-discovery-b-'));
    try {
      writeManifest(path.join(root, 'misc', 'dup'), validManifest('dup'));
      writeManifest(path.join(root, 'misc', 'only-a'), validManifest('only-a'));
      writeManifest(path.join(rootB, 'misc', 'dup'), validManifest('dup'));
      writeManifest(
        path.join(rootB, 'misc', 'only-b'),
        validManifest('only-b')
      );

      const result = discoverTools([root, rootB]);
      expect(result.tools.map((t) => t.manifest.id)).toEqual([
        'dup',
        'only-a',
        'only-b',
      ]);
      // The winning 'dup' comes from the first root
      const dup = result.tools.find((t) => t.manifest.id === 'dup')!;
      expect(dup.dir.startsWith(root)).toBe(true);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].error).toContain('duplicate tool id "dup"');
    } finally {
      fs.rmSync(rootB, { recursive: true, force: true });
    }
  });
});
