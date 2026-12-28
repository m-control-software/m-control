import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * packages/contracts as others get it: compiled, and found by its name through its
 * package.json. All other tests read its sources. This one builds it itself, into a
 * temporary folder, so it needs no step before it and never sees an old dist/.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const PACKAGE = path.join(REPO_ROOT, 'packages', 'contracts');
const TSC = path.join(REPO_ROOT, 'node_modules', 'typescript', 'bin', 'tsc');
const SCHEMA = 'packages/contracts/schemas/contracts.schema.json';

/** Far more than any of these needs: about two seconds, on a slow machine ten. */
const LIMIT_S = 60;
const TEST_TIMEOUT = (LIMIT_S + 10) * 1000;

let root: string;
let installed: string;

/** Runs Node. A process that hangs is stopped, and the error says which. */
function node(what: string, args: string[]) {
  const r = spawnSync(process.execPath, args, {
    cwd: root,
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
  const r = node('the build', [
    TSC,
    '-p',
    path.join(PACKAGE, 'tsconfig.json'),
    '--outDir',
    path.join(installed, 'dist'),
  ]);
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

  it('has the files that its package.json names', () => {
    const { main, types, exports } = JSON.parse(
      fs.readFileSync(path.join(installed, 'package.json'), 'utf-8')
    );
    for (const file of [main, types, ...Object.values<string>(exports['.'])]) {
      expect(fs.existsSync(path.join(installed, file)), file).toBe(true);
    }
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
    'writes the file that is in git, also from the build',
    () => {
      fs.rmSync(file(), { force: true });
      const first = node('pnpm contracts', SCRIPT);
      expect(first.stderr).toBe('');
      expect(first.status).toBe(0);
      expect(fs.readFileSync(file(), 'utf-8')).toBe(inRepo());
      expect(node('pnpm contracts', SCRIPT).stdout).toContain('up to date');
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
