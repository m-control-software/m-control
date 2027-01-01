import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as contracts from '@m-control/contracts';
// @ts-expect-error a script, so it has no types
import * as script from '../scripts/contracts-schema.mjs';

/**
 * packages/contracts as others get it: compiled, and found by its name through its
 * package.json. All other tests read its sources. This one builds it itself, into a
 * temporary folder, so it needs no step before it and never sees an old dist/.
 */

const { replaceFile, schemaText } = script as {
  replaceFile(old: string | undefined, next: string): string;
  schemaText(contracts: object): string;
};

const REPO_ROOT = path.resolve(__dirname, '..');
const PACKAGE = path.join(REPO_ROOT, 'packages', 'contracts');
const TSC = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const manifest = JSON.parse(
  fs.readFileSync(path.join(PACKAGE, 'package.json'), 'utf-8')
);
const SCHEMA = 'packages/contracts/schemas/contracts.schema.json';

/** Far more than any of these needs: about two seconds, on a slow machine ten. */
const LIMIT_S = 60;
const TEST_TIMEOUT = (LIMIT_S + 10) * 1000;

let root: string;
let installed: string;

/** Runs Node. A process that hangs is stopped, and the error says which. */
function node(what: string, args: string[], cwd = root) {
  const r = spawnSync(process.execPath, args, {
    cwd,
    encoding: 'utf8',
    timeout: LIMIT_S * 1000,
    killSignal: 'SIGKILL',
  });
  if (r.error) {
    const hung = (r.error as NodeJS.ErrnoException).code === 'ETIMEDOUT';
    throw new Error(
      hung
        ? `${what} did not end within ${LIMIT_S} s. Its output so far:\n${r.stdout}${r.stderr}`
        : `${what} could not be started: ${r.error.message}`
    );
  }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

const write = (name: string, content: string) => {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
};

/** A link to a folder. A junction needs no special rights on Windows. */
function link(name: string, target: string) {
  const at = path.join(root, 'node_modules', name);
  fs.symlinkSync(fs.realpathSync(target), at, 'junction');
}

beforeAll(() => {
  // A space and a `#`: a path is not a URL.
  root = fs.realpathSync.native(
    fs.mkdtempSync(path.join(os.tmpdir(), 'contracts build #'))
  );
  installed = path.join(root, 'node_modules', '@m-control', 'contracts');
  fs.mkdirSync(installed, { recursive: true });
  fs.copyFileSync(
    path.join(PACKAGE, 'package.json'),
    path.join(installed, 'package.json')
  );
  link('zod', path.join(PACKAGE, 'node_modules', 'zod'));
  // The build script of the package, with another place for what it writes.
  const [command, ...args] = manifest.scripts.build.split(' ');
  expect(command, 'the build script does more than tsc').toBe('tsc');
  expect(manifest.scripts.build).not.toMatch(/[&|;]/);
  const outDir = path.join(installed, 'dist');
  const r = node('the build', [TSC, ...args, '--outDir', outDir], PACKAGE);
  expect(r.status, r.stdout + r.stderr).toBe(0);
}, TEST_TIMEOUT);

afterAll(() => {
  // rmSync removes a link, never what it leads to.
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

describe('the built package', () => {
  const USE = `
    const id = '3f0c1c52-7a5e-4a50-9d3a-5b1f0a7c9e11';
    const ok = c.Action.safeParse({ idempotencyKey: id }).success;
    const bad = c.Action.safeParse({}).success;
    console.log(JSON.stringify([ok, bad, c.ROUTES.health.scope]));`;
  const answer = { status: 0, stdout: '[true,false,"public"]\n', stderr: '' };

  it(
    'loads with import',
    () => {
      const file = write(
        'by-name.mjs',
        `import * as c from '@m-control/contracts';${USE}`
      );
      expect(node('import', [file])).toEqual(answer);
    },
    TEST_TIMEOUT
  );

  // mctl is CommonJS.
  it(
    'loads with require',
    () => {
      const file = write(
        'by-name.cjs',
        `const c = require('@m-control/contracts');${USE}`
      );
      expect(node('require', [file])).toEqual(answer);
    },
    TEST_TIMEOUT
  );

  it(
    'loads with import() from CommonJS, and by its file:// URL',
    () => {
      const url = pathToFileURL(path.join(installed, 'dist', 'index.js')).href;
      for (const from of ['@m-control/contracts', url]) {
        const file = write(
          'later.cjs',
          `import(${JSON.stringify(from)}).then((c) => {${USE}});`
        );
        expect(node(`import('${from}')`, [file])).toEqual(answer);
      }
    },
    TEST_TIMEOUT
  );

  // A bundler for the browser needs it. Without "type": "module", tsc writes CommonJS,
  // and everything above still works. Only an ES module has no `default` here.
  it(
    'is an ES module',
    () => {
      const file = write(
        'is-esm.mjs',
        `import * as c from '@m-control/contracts';
         console.log('default' in c, 'module.exports' in c);`
      );
      expect(node('import', [file]).stdout).toBe('false false\n');
      const dist = path.join(installed, 'dist');
      for (const name of fs.readdirSync(dist).filter((f) => /\.js$/.test(f))) {
        const code = fs.readFileSync(path.join(dist, name), 'utf-8');
        expect(code, name).toMatch(/^export /m);
        expect(code, name).not.toMatch(/\bexports\.|\brequire\(/);
      }
    },
    TEST_TIMEOUT
  );

  // The build above writes to a temporary folder, so it cannot show this.
  it('is written to where its package.json says', () => {
    const args = manifest.scripts.build.split(' ').slice(1);
    const { stdout } = node(
      'tsc --showConfig',
      [TSC, ...args, '--showConfig'],
      PACKAGE
    );
    const { outDir } = JSON.parse(stdout).compilerOptions;
    expect(path.resolve(PACKAGE, outDir)).toBe(
      path.resolve(PACKAGE, path.dirname(manifest.main))
    );
  });

  it('says in its package.json where everything is, and what it needs', () => {
    expect(manifest.exports).toEqual({
      '.': { types: './dist/index.d.ts', default: './dist/index.js' },
    });
    // The first condition that fits wins, so `types` has to be the first one.
    expect(Object.keys(manifest.exports['.'])[0]).toBe('types');
    expect([manifest.main, manifest.types]).toEqual([
      'dist/index.js',
      'dist/index.d.ts',
    ]);
    for (const file of [manifest.main, manifest.types]) {
      expect(fs.existsSync(path.join(installed, file)), file).toBe(true);
    }
    expect(Object.keys(manifest.dependencies)).toEqual(['zod']);
  });
});

describe('scripts/contracts.mjs', () => {
  const SCRIPT = ['scripts/contracts.mjs'];
  const file = () => path.join(root, SCHEMA);
  const inRepo = () => fs.readFileSync(path.join(REPO_ROOT, SCHEMA), 'utf-8');

  beforeAll(() => {
    for (const name of ['contracts.mjs', 'contracts-schema.mjs']) {
      const script = path.join(REPO_ROOT, 'scripts', name);
      write(`scripts/${name}`, fs.readFileSync(script, 'utf-8'));
    }
  });

  it(
    'finds the file in git up to date, also from the build',
    () => {
      write(SCHEMA, inRepo());
      const r = node('pnpm contracts', SCRIPT);
      expect(r.stderr).toBe('');
      expect(r.stdout).toContain('up to date');
      expect(r.status).toBe(0);
    },
    TEST_TIMEOUT
  );

  it(
    'takes other line ends for no change',
    () => {
      const windows = inRepo().replaceAll(/\r?\n/g, '\r\n');
      write(SCHEMA, windows);
      const r = node('pnpm contracts', SCRIPT);
      expect(r.stderr).toBe('');
      expect(r.stdout).toContain('up to date');
      expect(fs.readFileSync(file(), 'utf-8')).toBe(windows);
    },
    TEST_TIMEOUT
  );

  it(
    'writes nothing when the file is missing',
    () => {
      fs.rmSync(file(), { force: true });
      for (const args of [SCRIPT, [...SCRIPT, '--same-version']]) {
        const r = node('pnpm contracts', args);
        expect(r.status).toBe(1);
        expect(r.stderr).toContain(`git checkout origin/main -- ${SCHEMA}`);
        expect(fs.existsSync(file())).toBe(false);
      }
    },
    TEST_TIMEOUT
  );

  it(
    'leaves the file alone when the version was not raised',
    () => {
      const other = inRepo().replace('"claude",', '');
      expect(other).not.toBe(inRepo());
      write(SCHEMA, other);
      const refused = node('pnpm contracts', SCRIPT);
      expect(refused.status).toBe(1);
      expect(refused.stderr).toContain('CONTRACT_VERSION');
      expect(fs.readFileSync(file(), 'utf-8')).toBe(other);

      const same = [...SCRIPT, '--same-version'];
      expect(node('pnpm contracts --same-version', same).status).toBe(0);
      expect(fs.readFileSync(file(), 'utf-8')).toBe(inRepo());
    },
    TEST_TIMEOUT
  );

  it(
    'refuses an argument that it does not know',
    () => {
      const r = node('pnpm contracts --nope', [...SCRIPT, '--nope']);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("'--nope'");
    },
    TEST_TIMEOUT
  );
});

/**
 * Both raise version 1 to 2 for another change. Far apart in the file, the changes
 * alone would merge without a word, and version 2 would mean two contracts.
 */
describe('two branches that raise the version to the same number', () => {
  const raised = { ...contracts, CONTRACT_VERSION: 2 };
  const one = { ...raised, Aaa: z.string() };
  const two = { ...raised, Zzz: z.string() };
  const both = { ...one, ...two };

  it(
    'conflict in the file, and `pnpm contracts` leads out of it',
    () => {
      const repo = path.join(root, 'merge');
      fs.mkdirSync(repo);
      // Those that change the outcome, whatever the developer has set.
      const settings = [
        'user.name=x',
        'user.email=x@example.com',
        'commit.gpgsign=false',
        'merge.conflictstyle=merge',
      ];
      const git = (...args: string[]) => {
        const r = spawnSync(
          'git',
          [...settings.flatMap((setting) => ['-c', setting]), ...args],
          { cwd: repo, encoding: 'utf8', timeout: LIMIT_S * 1000 }
        );
        if (r.error) throw new Error(`git ${args[0]}: ${r.error.message}`);
        return { status: r.status, output: r.stdout + r.stderr };
      };
      const commit = (text: string) => {
        fs.writeFileSync(path.join(repo, 'x.json'), text);
        for (const args of [
          ['add', '-A'],
          ['commit', '-qm', 'x'],
        ]) {
          expect(git(...args)).toEqual({ status: 0, output: '' });
        }
      };
      git('init', '-q', '-b', 'main');
      git('config', 'core.autocrlf', 'false');
      commit(schemaText(contracts));
      git('checkout', '-qb', 'one');
      commit(schemaText(one));
      git('checkout', '-q', 'main');
      commit(schemaText(two));

      const merge = git('merge', 'one');
      expect(merge.status, merge.output).toBe(1);
      const merged = fs.readFileSync(path.join(repo, 'x.json'), 'utf-8');
      // The changes themselves have merged. Only the line with the digest has not.
      expect(merged.match(/^<<<<<<< /gm)).toHaveLength(1);
      expect(merged).toMatch(
        /contracts:2",\n<<<<<<< .*\n {2}"\$comment": .*\n=======\n {2}"\$comment": .*\n>>>>>>> .*\n/
      );

      // As it is, and then with the file of either side.
      const next = schemaText(both);
      expect(() => replaceFile(merged, next)).toThrow(
        /after a merge.*git checkout origin\/main/
      );
      for (const side of [one, two]) {
        const old = schemaText(side);
        expect(() => replaceFile(old, next)).toThrow(/Raise it to 3/);
      }
    },
    TEST_TIMEOUT
  );
});

describe('the settings of the package', () => {
  // It also runs in the browser. DOM names are out too, because Node lacks some.
  const REFUSED: Record<string, string> = {
    process: 'process.exit(1);',
    'globalThis.process': 'globalThis.process;',
    Buffer: "Buffer.from('x');",
    'node:fs': "import * as fs from 'node:fs'; fs;",
    fs: "import { readFileSync } from 'fs'; readFileSync;",
    require: "require('fs');",
    'import()': "import('node:fs');",
    getBuiltinModule: "process.getBuiltinModule('fs');",
    __dirname: '__dirname;',
    setTimeout: 'setTimeout(() => {}, 1);',
    fetch: "fetch('x');",
    document: 'document.title;',
  };
  // Nothing sees these but a reviewer, and ESLint, which warns about the `any`.
  // When one is refused some day, correct packages/contracts/AGENTS.md.
  const NOT_SEEN: Record<string, string> = {
    'a cast of globalThis': '(globalThis as any).process.exit(1);',
  };

  it(
    'refuse what only Node or only a browser has',
    () => {
      const all = { ...REFUSED, ...NOT_SEEN };
      const files = Object.entries(all).map(([name, code], i) => {
        write(`probe/p${i}.ts`, `${code}\nexport {};\n`);
        return [`p${i}.ts`, name];
      });
      write(
        'probe/tsconfig.json',
        JSON.stringify({
          extends: path.join(PACKAGE, 'tsconfig.json').replaceAll('\\', '/'),
          compilerOptions: { rootDir: '.', noEmit: true },
          include: ['*.ts'],
          exclude: [],
        })
      );
      const { stdout } = node('the compiler', [
        TSC,
        '-p',
        'probe/tsconfig.json',
        '--pretty',
        'false',
      ]);
      const refused = files
        .filter(([file]) => stdout.includes(`${file}(1,`))
        .map(([, name]) => name);
      expect(refused, stdout).toEqual(Object.keys(REFUSED));
    },
    TEST_TIMEOUT
  );
});
