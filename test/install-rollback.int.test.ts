import * as fs from 'fs';
import { describe, expect, it } from 'vitest';
import {
  commit,
  inHome,
  installOk,
  mctl,
  pointer,
  running,
  snapshot,
  useSandbox,
  versions,
} from './install-sandbox';

/** The pointer to the current version, and going back to the previous one (ADR-0016). */

useSandbox();

describe('an install over a pointer', { timeout: 60_000 }, () => {
  it.each([
    ['is not JSON', '{'],
    ['is empty', ''],
    ['is null', 'null'],
    ['names no version', '{ "current": 5 }'],
  ])('that %s replaces it, and says so', (_what, content) => {
    commit('one');
    installOk();
    for (const next of ['one', 'two']) {
      const version = next === 'one' ? pointer().current : commit(next);
      fs.writeFileSync(inHome('app', 'current.json'), content);

      const output = installOk();

      const warnings = output.match(/^WARN .*$/gm);
      expect(warnings).toEqual([
        expect.stringContaining(inHome('app', 'current.json')),
      ]);
      expect(pointer()).toEqual({ formatVersion: 1, current: version });
      expect(running()).toBe(next);
      expect(mctl('rollback').stderr).toContain('is the only version');
    }
  });

  it('to a version that is gone does not keep it as the previous one', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();
    fs.rmSync(inHome('app', two), { recursive: true });
    const three = commit('three');
    expect(installOk()).not.toContain(two);
    // The one before it is still whole.
    expect(pointer()).toMatchObject({ current: three, previous: one });

    fs.rmSync(inHome('app', one), { recursive: true });
    installOk();
    expect(pointer()).toEqual({ formatVersion: 1, current: three });

    fs.rmSync(inHome('app', three), { recursive: true });
    const four = commit('four');
    installOk();
    expect(pointer()).toEqual({ formatVersion: 1, current: four });
  });
});

describe('mctl rollback', { timeout: 60_000 }, () => {
  it('goes back, and a second time forward again', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();

    const back = mctl('rollback');
    expect(back.status, back.stderr).toBe(0);
    expect(back.stdout).toContain(`from ${two} to ${one}`);
    expect(running()).toBe('one');
    expect(pointer()).toMatchObject({ current: one, previous: two });

    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('two');
  });

  it('is followed by an update that drops the version it left', () => {
    const one = commit('one');
    installOk();
    commit('two');
    installOk();
    mctl('rollback');
    const three = commit('three');
    installOk();
    expect(pointer()).toMatchObject({ current: three, previous: one });
    expect(versions()).toEqual([one, three].sort());
  });

  it('says so when there is nothing to go back to', () => {
    const one = commit('one');
    installOk();
    const before = snapshot();
    const r = mctl('rollback');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain(`${one} is the only version installed`);
    expect(r.stderr).toContain('check out the older commit');
    expect(snapshot()).toEqual(before);
  });

  it('works when the current version is broken', () => {
    commit('one');
    installOk();
    const two = commit('two');
    installOk();
    fs.rmSync(inHome('app', two, 'apps'), { recursive: true });
    const broken = mctl('--version');
    expect(broken.status).toBe(1);
    expect(broken.stderr).toContain(`version ${two} has no apps/mctl`);
    expect(mctl('rollback').status).toBe(0);
    expect(running()).toBe('one');
  });

  it('refuses a previous version that is not complete, and arguments', () => {
    const one = commit('one');
    installOk();
    const two = commit('two');
    installOk();
    expect(mctl('rollback', '--help').status).toBe(1);
    fs.rmSync(inHome('app', one, 'install.json'));
    const r = mctl('rollback');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('not complete');
    expect(pointer().current).toBe(two);
  });
});
