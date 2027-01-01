import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkProfiles } from '../src/commands/doctor-profiles';

/** In every label, path and unknown name here. Nothing that doctor says may have it: it gets pasted. */
const MARK = 'zebra';

describe('the profiles in mctl doctor', () => {
  let home: string;
  beforeEach(() => {
    const folder = path.join(os.tmpdir(), `${MARK}-doctor-`);
    home = fs.realpathSync.native(fs.mkdtempSync(folder));
  });
  afterEach(() => fs.rmSync(home, { recursive: true, force: true }));

  const folder = (name: string) => {
    const dir = path.join(home, `${MARK}-${name}`);
    fs.mkdirSync(dir);
    return dir;
  };
  const write = (content: string) => {
    fs.mkdirSync(path.join(home, '.m-control'), { recursive: true });
    fs.writeFileSync(path.join(home, '.m-control', 'config.json'), content);
  };
  /** What is said, each line with its level in front. Without a list there is no config file. */
  function said(profiles?: unknown, more = {}, env = {}): string[] {
    if (profiles !== undefined)
      write(
        JSON.stringify({
          configVersion: 1,
          agents: { claude: { profiles }, ...more },
        })
      );
    const lines: string[] = [];
    const level = (word: string) => (text: string) =>
      lines.push(`${word}: ${text}`);
    checkProfiles(
      { ok: level('ok'), warn: level('warn'), fail: level('fail') },
      { home, env, platform: process.platform }
    );
    expect(lines.join('\n')).not.toContain(MARK);
    return lines;
  }
  const levels = (lines: string[]) => lines.map((line) => line.split(':')[0]);

  it('are listed by their numbers, and the usual folder too', () => {
    const list = [{ label: `${MARK} work`, dir: folder('work') }];
    expect(said(list)).toEqual([
      'ok: Claude Code: its usual folder, .claude in the home folder',
      'ok: Claude Code, entry 1: with a label',
    ]);
    expect(said([...list, { dir: null }])).toEqual([
      'ok: Claude Code, entry 1: with a label',
      'ok: Claude Code, entry 2: its usual folder, .claude in the home folder, without a label',
    ]);
  });

  it.each<[string, NodeJS.ProcessEnv, RegExp]>([
    ['the home folder', {}, /^ok: .*no profile.*\.claude in the home folder/],
    [
      'the variable',
      { CLAUDE_CONFIG_DIR: path.resolve(`/${MARK}`) },
      /^ok: .*no profile.* in this terminal .*CLAUDE_CONFIG_DIR/,
    ],
  ])(
    'are none without a list, and the one folder is that of %s',
    (_what, env, says) => {
      for (const list of [undefined, [], null]) {
        const lines = said(list, {}, env);
        expect(lines).toHaveLength(1);
        expect(lines[0]).toMatch(says);
      }
    }
  );

  it.runIf(process.platform === 'win32')(
    'are none, and nobody reads a variable that leads to another computer',
    () => {
      const env = { CLAUDE_CONFIG_DIR: `\\\\${MARK}\\share` };
      expect(said(undefined, {}, env)).toEqual([
        expect.stringMatching(/^warn: .*another computer/),
      ]);
      expect(said([{}], {}, env).at(-1)).toMatch(/^warn: .*another computer/);
    }
  );

  it('cannot be used with one wrong entry, and it says what is read then', () => {
    const lines = said([
      { label: MARK, dir: folder('a') },
      { dir: `${MARK}-b` },
    ]);
    expect(lines).toEqual([
      expect.stringMatching(/^fail: Claude Code, entry 2: "dir" .*/),
      expect.stringMatching(/^warn: .*no entry .*\.claude in the home folder/),
    ]);
  });

  it('are checked also when another section of the config is wrong', () => {
    const dir = folder('work');
    const agents = { claude: { profiles: [{ dir }] } };
    write(JSON.stringify({ configVersion: 1, agents, paths: 5, runtimes: 5 }));
    expect(levels(said())).toEqual(['ok', 'ok']);
  });

  it('are not checked in a config that cannot be used, and nothing is made up', () => {
    write(`{ "configVersion": 1, "token": ${MARK} }`);
    const lines = said();
    expect(lines).toEqual([
      expect.stringMatching(/^warn: .*not checked.*only one config folder/),
    ]);
  });

  it('warn of a folder that is not there, or is none', () => {
    const file = path.join(home, `${MARK}.txt`);
    fs.writeFileSync(file, '');
    const list = [{ dir: path.join(home, `${MARK}-none`) }, { dir: file }];
    const [, ...lines] = said(list);
    expect(lines).toEqual([
      expect.stringMatching(/^warn: Claude Code, entry 1: .*no folder.*until/),
      expect.stringMatching(/^warn: Claude Code, entry 2: .*no folder.*until/),
    ]);
  });

  it('say nothing of the usual folder when it is not there: it is always read', () => {
    expect(levels(said([{ label: MARK }]))).toEqual(['ok']);
  });

  it('warn of a field and of an agent that this version does not know', () => {
    const lines = said([{}, { label: MARK, path: MARK, dir: folder('a') }], {
      [`${MARK}s`]: {},
    });
    expect(levels(lines)).toEqual(['warn', 'warn', 'ok', 'ok']);
    expect(lines.join('\n')).toMatch(
      /Name 2 in "agents"[^]*entry 2: .*field 2/
    );
    const [typo] = said([{ dir: folder('b') }, { label: MARK, path: MARK }]);
    expect(typo).toMatch(
      /^warn: Claude Code, entry 2: .*field 2.*usual folder/
    );
  });

  it('warn of two paths to one folder', () => {
    const dir = folder('work');
    const link = path.join(home, `${MARK}-link`);
    fs.symlinkSync(dir, link, 'junction');
    fs.symlinkSync(dir, path.join(home, '.claude'), 'junction');
    const lines = said([{ dir }, { dir: link }]);
    expect(levels(lines)).toEqual(['ok', 'ok', 'ok', 'warn', 'warn']);
    expect(lines[3]).toMatch(/entry 1: .*the usual folder.*twice/);
    expect(lines[4]).toMatch(/entry 2: .*the usual folder.*twice/);
    fs.rmSync(path.join(home, '.claude'));
    expect(said([{ dir }, { dir: link }]).at(-1)).toMatch(
      /^warn: .*entry 2: .*entry 1.*twice/
    );
  });

  it('warn when the variable of this terminal names none of them', () => {
    const dir = folder('work');
    const third = folder('third');
    const env = { CLAUDE_CONFIG_DIR: third };
    const lines = said([{ dir }], {}, env);
    expect(levels(lines)).toEqual(['ok', 'ok', 'warn']);
    expect(lines[2]).toMatch(/CLAUDE_CONFIG_DIR.*not shown.*entry/);
    for (const named of [`${dir}${path.sep}`, path.join(home, '.claude'), ''])
      expect(
        said([{ dir }], {}, { CLAUDE_CONFIG_DIR: named }),
        named
      ).toHaveLength(2);
  });
});
