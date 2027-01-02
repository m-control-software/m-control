import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  WINDOWS,
  commit,
  env,
  inHome,
  install,
  installOk,
  mctl,
  read,
  running,
  sandbox,
  useSandbox,
  versions,
  write,
} from './install-sandbox';

/**
 * The program for the window and the autostart, which an install makes on Windows and no version owns (scripts/launcher/window.js).
 * Here it is a small stand-in, and the ways in which it cannot be made: each leaves the install as good as without it. The real
 * one, which is replaced while it runs: scripts/smoke-install.mjs.
 */

useSandbox();

const SOURCES = 'apps/kiosk/src';
const program = () => inHome('window', 'm-control-window.exe');

/** A program that says `text` for `--check`. It never runs for long. */
function writeProgram(text: string): void {
  write(
    `${SOURCES}/Program.cs`,
    `public static class Program {
       public static int Main(string[] args) {
         System.Console.WriteLine(args[0] == "--stop" ? "none runs" : "${text}");
         return 0;
       }
     }`
  );
  // Only for the window, and there is no WebView2 to compile it with.
  write(`${SOURCES}/Window.cs`, 'this is no C#');
  fs.copyFileSync(
    path.resolve(__dirname, '..', SOURCES, 'm-control-window.manifest'),
    path.join(
      path.dirname(path.join(sandbox, 'repo', SOURCES, 'x')),
      'm-control-window.manifest'
    )
  );
}

it.skipIf(WINDOWS)(
  'is made on Windows only, and a version has its sources',
  () => {
    writeProgram('one');
    const version = commit('one');
    installOk();
    expect(fs.existsSync(inHome('app', version, SOURCES, 'Program.cs'))).toBe(
      true
    );
    expect(fs.existsSync(inHome('window'))).toBe(false);
    expect(install('--with-webview2').status).toBe(0);
    expect(install('--with-everything').status).toBe(2);
  }
);

describe.skipIf(!WINDOWS)('on Windows', { timeout: 60_000 }, () => {
  it('is made once for the same sources, and follows a rollback', () => {
    writeProgram('one');
    commit('one');
    const said = installOk();
    expect(said).toContain('OK The autostart is ready. There is no window');
    expect(said).toContain('-Window yes');
    expect(read(inHome('window', 'node.txt'))).toBe(
      fs.realpathSync.native(process.execPath)
    );
    const first = fs.readFileSync(program());

    commit('the same program');
    expect(installOk()).not.toContain('autostart');
    expect(fs.readFileSync(program()).equals(first)).toBe(true);

    writeProgram('two');
    commit('two');
    installOk();
    expect(
      fs.readFileSync(program()).includes(Buffer.from('two', 'utf16le'))
    ).toBe(true);
    expect(mctl('rollback').status).toBe(0);
    expect(
      fs.readFileSync(program()).includes(Buffer.from('one', 'utf16le'))
    ).toBe(true);
    expect(fs.existsSync(inHome('window', 'next'))).toBe(false);
  });

  it('stays as it was when the new one does not compile, and the version is installed', () => {
    writeProgram('one');
    commit('one');
    installOk();
    const before = fs.readFileSync(program());
    write(`${SOURCES}/Program.cs`, 'this is no C# either');
    const version = commit('two');
    const r = install();
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('the C# compiler of Windows failed');
    expect(r.stderr).toContain('run the installer again');
    expect(running()).toBe('two');
    expect(versions()).toContain(version);
    expect(fs.readFileSync(program()).equals(before)).toBe(true);
    expect(fs.existsSync(inHome('window', 'next'))).toBe(false);
  });

  it('is missing when Windows has no compiler, and the version is installed', () => {
    writeProgram('one');
    commit('one');
    env.WINDIR = sandbox;
    const r = install();
    expect(r.status).toBe(0);
    expect(r.stderr).toContain('the C# compiler of Windows is missing');
    expect(running()).toBe('one');
    expect(fs.existsSync(program())).toBe(false);
  });

  it('has no window when the download is another file, and the version is installed', () => {
    writeProgram('one');
    commit('one');
    const file = path.join(sandbox, 'sdk.nupkg');
    fs.writeFileSync(file, 'something else');
    const r = install(`--with-webview2=${file}`);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('is not the file that was expected');
    expect(r.stdout).toContain('WARN The WebView2 SDK could not be used');
    expect(fs.existsSync(file)).toBe(false);
    expect(fs.readdirSync(inHome('window', 'sdk'))).toEqual([]);
    expect(fs.existsSync(program())).toBe(true);
    expect(running()).toBe('one');
  });

  it('stays after a rollback to a version from before it', () => {
    commit('before');
    installOk();
    writeProgram('one');
    commit('one');
    installOk();
    const r = mctl('rollback');
    expect(r.status).toBe(0);
    expect(r.stderr).toBe('');
    expect(running()).toBe('before');
    expect(fs.existsSync(program())).toBe(true);
  });
});
