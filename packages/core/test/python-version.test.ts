import { describe, expect, it } from 'vitest';
import {
  describeOldPython,
  isPythonTooOld,
  OLDEST_PYTHON,
  parsePythonVersion,
} from '../src/runner/python-version';

describe('parsePythonVersion', () => {
  it.each([
    ['Python 3.11.9\n', '3.11.9'],
    ['Python 3.13.0rc1\r\n', '3.13.0rc1'],
    ['Python 2.7.18\n', '2.7.18'],
    // Some distributions print a line of their own first.
    ['a warning\nPython 3.12.3\n', '3.12.3'],
  ])('reads %j', (output, version) => {
    expect(parsePythonVersion(output)).toBe(version);
  });

  it.each([
    '',
    'v24.1.0\n',
    // What `python` says on a Windows without Python.
    'Python was not found; run without arguments to install from the Microsoft Store\n',
  ])('finds none in %j', (output) => {
    expect(parsePythonVersion(output)).toBeUndefined();
  });
});

describe('isPythonTooOld', () => {
  const [major, minor] = OLDEST_PYTHON.split('.').map(Number);

  it.each(['2.7.18', '3.9.21', `${major}.${minor - 1}.12`])(
    'refuses %s',
    (version) => expect(isPythonTooOld(version)).toBe(true)
  );

  it.each([
    `${major}.${minor}.0`,
    `${major}.${minor}.0rc1`,
    `${major}.${minor + 1}`,
    `${major + 1}.0.0`,
  ])('accepts %s', (version) => expect(isPythonTooOld(version)).toBe(false));
});

it('says which Python it is, which one it takes and where to name it', () => {
  const text = describeOldPython('py', '3.10.12');
  for (const part of [
    '"py"',
    '3.10.12',
    OLDEST_PYTHON,
    'runtimes.python',
    // The config of the project wins over the one of the user.
    ' .m-control/config.json of this folder',
    '~/.m-control/config.json',
  ]) {
    expect(text).toContain(part);
  }
});
