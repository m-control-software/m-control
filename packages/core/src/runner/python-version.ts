import { execFile } from 'child_process';

/**
 * The oldest Python that a tool can count on, and the only place in the code that
 * has the number. All tools share it: ADR-0010 says why no manifest names its own.
 * test/agent-config.test.ts keeps it equal to `.python-version`, which CI tests with.
 */
export const OLDEST_PYTHON = '3.11';

/**
 * `3.10.12` from the output of `python --version`: `Python 3.10.12`, on stderr in
 * Python 2. Undefined when `output` names no Python.
 */
export function parsePythonVersion(output: string): string | undefined {
  return /^Python (\d+\.\d+\S*)/m.exec(output)?.[1];
}

/**
 * The version of a Python, from the command itself. Undefined when it is none, and when
 * it says nothing within `limitMs`: then it is ended.
 */
export function askPythonVersion(
  command: string,
  limitMs = 5_000
): Promise<string | undefined> {
  return new Promise((resolve) => {
    execFile(
      command,
      ['--version'],
      { timeout: limitMs, killSignal: 'SIGKILL', windowsHide: true },
      (_err, stdout, stderr) => resolve(parsePythonVersion(stdout + stderr))
    );
  });
}

/** `version` as parsePythonVersion returns it. */
export function isPythonTooOld(version: string): boolean {
  const [major, minor] = version.split('.').map((part) => parseInt(part, 10));
  const [oldestMajor, oldestMinor] = OLDEST_PYTHON.split('.').map(Number);
  return major < oldestMajor || (major === oldestMajor && minor < oldestMinor);
}

/** What is wrong and what to do, for a version that isPythonTooOld. */
export function describeOldPython(command: string, version: string): string {
  return (
    `"${command}" is Python ${version}, and the tools need ${OLDEST_PYTHON} or ` +
    `newer. Install a newer Python, or name the command of one as ` +
    `runtimes.python: in .m-control/config.json of this folder if it sets that, ` +
    `otherwise in ~/.m-control/config.json.`
  );
}
