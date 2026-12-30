import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * How `mctl hub open` leads a browser to the page: a file that names the address, and the
 * program of the system that opens such a file. The address has a one-time code in it, and a
 * command line can be read by others, so only the path of the file is on one.
 */
export const openFileOf = (stateDir: string) =>
  path.join(stateDir, 'open.html');

/** How long a program that opens the file has to say that it cannot. */
const LAUNCH_MS = 2000;

/** The addresses that `--at` takes: this machine, with the port of a dev server. */
export function isAddressHere(address: string): boolean {
  const [, port] =
    /^http:\/\/(?:127\.0\.0\.1|localhost):(\d{1,5})\/?$/.exec(address) ?? [];
  return port !== undefined && Number(port) > 0 && Number(port) < 65536;
}

/** Writes the file that leads to `address` with the code, in the place of the one before. */
export function writeOpenFile(
  stateDir: string,
  address: string,
  code: string
): string {
  const file = openFileOf(stateDir);
  const target = `${new URL(address).origin}/#code=${encodeURIComponent(code)}`;
  // Made anew: the mode counts only for a file that was not there.
  fs.rmSync(file, { force: true });
  fs.writeFileSync(
    file,
    `<!doctype html>\n<meta charset="utf-8">\n<title>m-control</title>\n` +
      `<meta http-equiv="refresh" content="0;url=${target}">\n`,
    { mode: 0o600, flag: 'wx' }
  );
  return file;
}

/** One that is left has a code that is dead after a minute. So it is no harm when it stays. */
export function removeOpenFile(stateDir: string): void {
  const file = openFileOf(stateDir);
  // Most of the time there is none, and maybe no folder either.
  if (!fs.existsSync(file)) return;
  try {
    fs.rmSync(file, { force: true });
  } catch (err) {
    console.error(`${file} could not be deleted (${String(err)}).`);
  }
}

interface Launch {
  command: string;
  args: string[];
  options: { windowsHide?: boolean; detached?: boolean };
}

/** What opens a file with the program that the user has chosen for it. */
export function launchOf(
  file: string,
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env
): Launch {
  if (platform !== 'win32') {
    // It can stay for as long as the browser. In a session of its own, Ctrl+C here does not end it.
    return { command: 'xdg-open', args: [file], options: { detached: true } };
  }
  // The full path: a rundll32.exe in the working directory would come first otherwise.
  const windows = env['SystemRoot'] ?? 'C:\\Windows';
  return {
    command: path.win32.join(windows, 'System32', 'rundll32.exe'),
    // Not `url.dll,FileProtocolHandler`: that one does nothing, and says nothing, for a folder such
    // as `C:\\Users\\Michał` when the code page of the system does not have every letter of it.
    args: ['shell32.dll,ShellExec_RunDLL', file],
    options: { windowsHide: true },
  };
}

/** Hands the file over. Gives what went wrong, as far as the program says so at once. */
export function openInBrowser(file: string): Promise<string | undefined> {
  const { command, args, options } = launchOf(file);
  const name = path.basename(command);
  return new Promise((resolve) => {
    const child = spawn(command, args, { ...options, stdio: 'ignore' });
    const timer = setTimeout(() => resolve(undefined), LAUNCH_MS);
    const finish = (fault?: string) => {
      clearTimeout(timer);
      resolve(fault);
    };
    child.once('error', (err: NodeJS.ErrnoException) =>
      finish(
        err.code === 'ENOENT'
          ? `there is no ${name}`
          : `${name}: ${err.code ?? 'it did not start'}`
      )
    );
    child.once('exit', (code, signal) =>
      finish(code === 0 ? undefined : `${name} ended with ${code ?? signal}`)
    );
    child.unref();
  });
}
