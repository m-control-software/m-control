import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { pathToFileURL } from 'url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

/**
 * scripts/leaks.mjs (`pnpm leaks`). Everything planted here is put together from parts, or
 * the check would find it in this file. Each run starts a Node of its own, so a run has
 * many files.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'leaks.mjs');

let root: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'leaks-'));
  spawnSync('git', ['init', '--quiet'], { cwd: root });
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

function check(files: Record<string, string | Buffer>) {
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(root, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  const r = spawnSync(process.execPath, [SCRIPT, `--root=${root}`], {
    encoding: 'utf8',
    // It takes a second. A pattern that goes back and forth would take hours.
    timeout: 15_000,
  });
  // `✗ <file>:<line>  <what>: <shown>`
  const found = [...r.stderr.matchAll(/^✗ (.+?):(\d+) {2}(.+)$/gm)].map(
    ([, file, line, what]) => ({ file, line: Number(line), what })
  );
  return { ...r, found };
}

/** Each text in a file of its own, in its third line. */
const inFiles = (texts: string[], folder = 'docs') =>
  Object.fromEntries(
    texts.map((t, i) => [
      `${folder}/f${String(i).padStart(2, '0')}.md`,
      `One.\nTwo.\n${t}\n`,
    ])
  );

const users = ['Us', 'ers'].join('');
const home = ['ho', 'me'].join('');
const at = '@';
const long = 'a1b2c3d4e5'.repeat(4);

describe('pnpm leaks finds', () => {
  it.each<[string, string, string[], string?]>([
    [
      'a path with the folder of a user',
      'jan',
      [
        `C:\\${users}\\jan.kowalski\\source`,
        `{"cwd":"C:\\\\${users}\\\\jan\\\\acme"}`,
        `c:/${users}/jan/source`,
        `/c/${users}/jan/x`,
        `/mnt/c/${users}/jan/x`,
        `file:///C:/${users}/jan/x`,
        `C:%5C${users}%5Cjan%5Cx`,
        `/${home}/jan/work`,
        `"/${home}/jan"`,
        `file:///${home}/jan/x`,
        `/${users}/jan/Library`,
        `"\\/${home}\\/jan\\/x"`,
        `"C:\\/${users}\\/jan"`,
        `\\\\wsl$\\Ubuntu\\${home}\\jan`,
        `C--${users}-jan-source-acme`,
        `projects/-${home}-jan-work-acme`,
      ],
    ],
    [
      'a mail address',
      'jan',
      [
        `jan.kowalski${at}acme.pl`,
        `Write to <jan${at}mail.acme.com>.`,
        `?user=jan.kowalski${'%40'}acme.pl&x=1`,
        `jan+x${at}acme.technology,`,
      ],
    ],
    [
      'something with the shape of a token or a key',
      long.slice(0, 12),
      [
        `sk-ant-api03-${long}`,
        `sk-proj-${long}`,
        `ghp_${long}`,
        `github_pat_${long}`,
        `glpat-${long}`,
        `npm_${long}`,
        `xoxb-${long}`,
        `AIza${long}`,
        `AKIA${'A1B2C3D4E5F6G7H8'}`,
        `eyJ${long}.eyJ${long}.${long}`,
        `Authorization: Bearer ${long}`,
        `-----BEGIN RSA PRIVATE ${'KEY'}-----`,
      ],
    ],
    [
      'an address of a computer',
      '10.20.30.40',
      ['10.20.30.40', 'http://10.20.30.40:80/x'],
      'packages/x/test/fixtures/golden',
    ],
    [
      'a folder of another computer',
      'FILESRV01',
      ['\\\\FILESRV01\\projects', '"\\\\\\\\FILESRV01\\\\projects\\\\acme"'],
      'packages/x/test/fixtures',
    ],
  ])('%s', (what, secret, texts, folder) => {
    const r = check(inFiles(texts, folder));
    expect(r.found.map((f) => f.file)).toEqual(
      Object.keys(inFiles(texts, folder))
    );
    for (const f of r.found) {
      expect(f.line).toBe(3);
      expect(f.what).toContain(what);
    }
    expect(r.stderr).not.toContain(secret);
    expect(r.stderr).toContain('add an exception with its reason');
    expect(r.status).toBe(1);
  });

  it('also what PowerShell wrote as UTF-16, and what has a NUL in it', () => {
    const text = `One.\r\nC:\\${users}\\jan\\x\r\n`;
    const r = check({
      'a.txt': Buffer.from(`\ufeff${text}`, 'utf16le'),
      'b.txt': Buffer.from(text, 'utf16le'),
      'c.txt': Buffer.from(text, 'utf16le').swap16(),
      'd.txt': `\0${text}`,
    });
    expect(r.found.map((f) => `${f.file}:${f.line}`)).toEqual([
      'a.txt:2',
      'b.txt:2',
      'c.txt:2',
      'd.txt:2',
    ]);
  });

  it('also in the name of a file, and does not say it', () => {
    const r = check({
      [`docs/C--${users}-jan-proj/a.md`]: 'x',
      [`docs/jan${at}acme.pl.md`]: `Text: jan${at}acme.pl`,
      [`docs/ghp_${long}`]: 'x',
      [`docs/icon${at}2x.png`]: 'x',
    });
    expect(r.found.map((f) => f.what.split(':')[0]).sort()).toEqual([
      'a mail address',
      'a mail address in the name of the file',
      'a path with the folder of a user in the name of the file',
      'something with the shape of a token or a key in the name of the file',
    ]);
    expect(r.stderr).not.toMatch(/jan|a1b2/);
  });

  // Making a link needs a right that not everybody has on Windows.
  it.skipIf(process.platform === 'win32')(
    'also in the target of a link',
    () => {
      fs.symlinkSync(`/${home}/jan/x`, path.join(root, 'link'));
      expect(check({ 'a.md': 'x' }).found).toMatchObject([{ file: 'link' }]);
    }
  );

  it('every one of several in a line, each once', () => {
    const r = check({
      'a.md': `/${home}/jan/a /${home}/jan/b jan${at}acme.pl`,
    });
    expect(r.found).toHaveLength(2);
  });
});

describe('pnpm leaks finds nothing', () => {
  it('in what only looks like it', () => {
    const r = check({
      ...inFiles([
        `C:\\${users}\\<name>\\x, C:\\${users}\\Public, C:\\${users}\\Default\\x`,
        `C:\\${users}\\%USERNAME%\\x, C:\\${users}\\$env:USERNAME\\x`,
        `"C:\\\\${users}\\\\you\\\\x"`,
        `/${home}/node/app, /${home}/runner, /${home}/vscode/x, /${home}/$USER/x`,
        `GET /${users}/{id}, https://api.example.com/${users}/12`,
        `/${home}/someone, /${users}/Shared/x, /${home}/a/b, C:\\${users}\\…`,
        `git clone git${at}github.com:o/r.git`,
        `package${at}1.2.3, @scope/x${at}4.5.6-beta.1, x${at}127.0.0.1`,
        `noreply${at}anthropic.com, no-reply${at}acme.pl, a${at}users.noreply.github.com`,
        `a${at}example.com, a${at}mail.example.org, a${at}x.test, a${at}x.invalid`,
        `icon${at}2x.png, @media (x), user${at}host`,
        'Bearer <token>, Bearer ${token}, Basic authentication-is-not-a-token',
        'sk-this-is-a-class-name-of-a-page, npm_config_registry, ghp_x',
        '12.6.0.0, 10.20.30.40, \\\\FILESRV01\\x',
      ]),
      ...inFiles(
        [
          '127.0.0.1, 0.0.0.0, 192.0.2.7, 203.0.113.9, 1.2.3, 999.1.1.1, 1.2.3.4.5',
          '"D:\\\\work\\\\x", "a\\\\b\\\\c", \\\\server\\share, \\\\.\\pipe\\x',
        ],
        'test/fixtures'
      ),
      'pnpm-lock.yaml': `a${at}acme.pl`,
      'picture.png': Buffer.from(`\0\0jan${at}acme.pl`),
    });
    expect(r.stderr).toBe('');
    expect(r.stdout).toContain('leaks: 16 files, nothing personal');
    expect(r.status).toBe(0);
  });

  it('in a long line without a space, and is quick', () => {
    const r = check({
      'a.txt': `${'a.b-c'.repeat(200_000)}\n${'\\'.repeat(200_000)}\n${'/x'.repeat(200_000)}`,
    });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('in this repository', () => {
    const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});

describe('pnpm leaks cannot run', () => {
  it('without a file, without git and with an unknown argument', () => {
    expect(check({}).status).toBe(2);
    const run = (arg: string) =>
      spawnSync(process.execPath, [SCRIPT, arg], { encoding: 'utf8' });
    expect(run(`--root=${path.join(root, 'nothing')}`).status).toBe(2);
    expect(run('--rot=x')).toMatchObject({ status: 2 });
  });
});

describe('a recording', () => {
  const FIRST = {
    recording: 'claude-code-sessions',
    format: 1,
    os: 'windows',
    everyMs: 250,
    part: 'terminal',
    startTimes: true,
    madeUp: [] as string[],
  };
  const FILE = {
    at: 412,
    file: 'P1.json',
    by: 'folder',
    seen: 'changed',
    fields: {
      pid: 'P1',
      sessionId: 'S1',
      cwd: 'D1',
      status: 'other-1',
      statusUpdatedAt: 398,
      procStart: '-18400000',
    } as Record<string, unknown>,
  };
  const LOG = {
    at: 420,
    log: 'S1/A1',
    lines: [
      { type: 'assistant', content: ['text'], timestamp: 419 },
    ] as object[],
  };
  const LAST = {
    end: true,
    words: { 'other-1': 'pondering' } as Record<string, string>,
    names: ['brandNew'],
    dropped: { file: ['name', 'brandNew'], log: ['uuid'], message: ['usage'] },
    droppedOther: 0,
  };
  const text = (...lines: unknown[]) =>
    lines
      .map((l) => (typeof l === 'string' ? l : JSON.stringify(l)))
      .join('\n') + '\n';
  const good = text(FIRST, FILE, LOG, LAST);
  const folder = 'packages/agents/test/fixtures/golden';
  const fields = (more: object) => ({
    ...FILE,
    fields: { ...FILE.fields, ...more },
  });

  it('passes when every value is one that its rule allows', () => {
    const r = check({
      [`${folder}/a.jsonl`]: good,
      [`${folder}/a.made-up.jsonl`]: text(
        { ...FIRST, madeUp: ['the start time of P1 after line 3'] },
        FILE,
        LAST
      ),
      // Not ours: a file of this kind that is no recording.
      'packages/agents/test/fixtures/other.jsonl': '{"a":1}\n',
    });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it('is every .jsonl with the golden fixtures, or an exception says no', async () => {
    const rules = (await import(
      pathToFileURL(path.join(REPO_ROOT, 'scripts', 'leaks-rules.mjs')).href
    )) as {
      NO_RECORDING: string;
      leaksIn(
        file: string,
        text: string,
        exceptions?: object[]
      ): { found: object[] };
    };
    const file = `${folder}/transcript.jsonl`;
    const found = (text: string, ...exceptions: object[]) =>
      rules.leaksIn(file, text, exceptions).found.length;
    const exception = { file, text: rules.NO_RECORDING, reason: 'x' };
    expect(found('{"a":1}\n')).toBeGreaterThan(0);
    expect(found('{"a":1}\n', exception)).toBe(0);
    // Nothing else is allowed by that.
    expect(found(`{"a":"jan${at}acme.pl"}\n`, exception)).toBe(1);
  });

  it('fails for everything else, wherever it is', () => {
    const bad: Record<string, [number, string]> = {
      'a real PID': [2, text(FIRST, fields({ pid: 23144 }), LAST)],
      'a real PID in a name': [
        2,
        text(FIRST, { ...FILE, file: '23144.json' }, LAST),
      ],
      'a real time': [
        2,
        text(FIRST, fields({ statusUpdatedAt: 1798715656591 }), LAST),
      ],
      'a real start time': [
        2,
        text(FIRST, fields({ procStart: '134123456789012345' }), LAST),
      ],
      'a word that is not on the list': [
        2,
        text(FIRST, fields({ status: 'acme' }), LAST),
      ],
      'a folder': [2, text(FIRST, fields({ cwd: 'D:\\work\\acme' }), LAST)],
      'a field without a rule': [
        2,
        text(FIRST, fields({ title: 'acme' }), LAST),
      ],
      'a text in a log': [
        3,
        text(FIRST, FILE, { ...LOG, lines: [{ text: 'acme' }] }, LAST),
      ],
      'a name that nobody has seen': [
        3,
        text(FIRST, FILE, { ...LAST, names: [] }),
      ],
      'a word for an other-N that is not there': [
        3,
        text(FIRST, FILE, { ...LAST, words: { 'other-2': 'x' } }),
      ],
      'no last line': [2, text(FIRST, FILE)],
      'no first line': [1, text(FILE, LAST)],
      'two recordings in one': [3, text(FIRST, FILE, FIRST, LAST)],
      'half a line': [3, text(FIRST, FILE, '{"at":1', LAST)],
      'made up, and its name does not say so': [
        1,
        text({ ...FIRST, madeUp: ['x'] }, FILE, LAST),
      ],
    };
    const names = Object.keys(bad);
    const r = check({
      ...Object.fromEntries(
        names.map((n, i) => [
          `${folder}/claude-code-sessions-${String(i).padStart(2, '0')}.jsonl`,
          bad[n][1],
        ])
      ),
      [`${folder}/claude-code-sessions.made-up.jsonl`]: good,
      'elsewhere.jsonl': text(FIRST, FILE),
      [`${folder}/lost-its-first-line.jsonl`]: text(
        fields({ pid: 23144 }),
        LAST
      ),
    });
    names.forEach((name, i) => {
      const file = `${folder}/claude-code-sessions-${String(i).padStart(2, '0')}.jsonl`;
      const lines = r.found.filter((f) => f.file === file).map((f) => f.line);
      expect(lines, name).toContain(bad[name][0]);
    });
    expect([
      ...new Set(
        r.found
          .filter((f) => /made-up|elsewhere|lost/.test(f.file))
          .map((f) => f.file)
      ),
    ]).toEqual([
      'elsewhere.jsonl',
      `${folder}/claude-code-sessions.made-up.jsonl`,
      `${folder}/lost-its-first-line.jsonl`,
    ]);
    for (const secret of ['23144', '1798715656591', 'acme', '134123456789'])
      expect(r.stderr).not.toContain(secret);
    expect(r.status).toBe(1);
  });
});
