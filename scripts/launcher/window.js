'use strict';

/**
 * Makes m-control-window.exe, which starts the hub at logon and covers one screen with the dashboard, from the sources of
 * a version (ADR-0020). Windows only. after-switch.js of a version uses follow(). A checkout makes its own one with
 *
 *   node scripts/launcher/window.js <folder> <folder of the SDK> [SMOKE]
 *
 * The program lies outside of the versions, because what Windows starts at logon needs a path that never changes:
 *
 *   ~/.m-control/window/
 *     m-control-window.exe, *.dll   the program, and the WebView2 of Microsoft that it was made with
 *     sdk/                          what scripts/kiosk-sdk.ps1 has downloaded, when the user wanted it
 *     made-from.txt                 a hash of the sources: the same ones are not compiled again
 *     node.txt                      the Node to start `mctl` with
 *     window.log, profile/          of the program itself
 */

const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PROGRAM = 'm-control-window.exe';
/** What kiosk-sdk.ps1 writes last, so a folder that has it has all of the SDK. */
const SDK_MARK = 'webview2-sdk.txt';
const COMPILE_MS = 60_000;
/** Longer than the program gives its window to end. */
const STOP_MS = 20_000;
/** The first start of a new program can wait for a virus scanner. */
const TRIAL_MS = 30_000;

const hasSdk = (sdk) => fs.existsSync(path.join(sdk, SDK_MARK));
const dllsIn = (folder) =>
  fs.readdirSync(folder).filter((name) => name.endsWith('.dll'));

/** Compiles with the compiler that is a part of Windows. Without the SDK the program has no window. */
function compile(sources, sdk, folder, define) {
  const windows = process.env.WINDIR ?? 'C:\\Windows';
  const csc = path.join(
    windows,
    'Microsoft.NET',
    'Framework64',
    'v4.0.30319',
    'csc.exe'
  );
  if (!fs.existsSync(csc)) {
    throw new Error(
      'the C# compiler of Windows is missing. It comes with .NET Framework 4.8, a part of Windows 10 and 11'
    );
  }
  const withWindow = hasSdk(sdk);
  const dlls = withWindow ? dllsIn(sdk) : [];
  for (const name of dlls)
    fs.copyFileSync(path.join(sdk, name), path.join(folder, name));
  const defines = [withWindow ? '' : 'NO_WINDOW', define ?? ''].filter(Boolean);
  const r = spawnSync(
    csc,
    [
      ...['/nologo', '/target:winexe', '/platform:x64', '/optimize+'],
      ...['/warnaserror+', '/utf8output'],
      `/out:${path.join(folder, PROGRAM)}`,
      `/win32manifest:${path.join(sources, 'm-control-window.manifest')}`,
      ...defines.map((name) => `/define:${name}`),
      // Not the loader, which is no .NET.
      ...dlls
        .filter((name) => name.startsWith('Microsoft.'))
        .map((name) => `/r:${path.join(folder, name)}`),
      ...fs
        .readdirSync(sources)
        .filter((name) => name.endsWith('.cs'))
        .filter((name) => withWindow || name !== 'Window.cs')
        .map((name) => path.join(sources, name)),
    ],
    { encoding: 'utf8', timeout: COMPILE_MS, windowsHide: true }
  );
  if (r.status !== 0) {
    const said = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim();
    throw new Error(
      `the C# compiler of Windows failed (${r.error?.message ?? `exit code ${r.status}`})${said ? `:\n${said}` : ''}`
    );
  }
}

/** Two versions with the same sources and the same SDK have the same program. */
function hashOf(sources, sdk) {
  const hash = createHash('sha256');
  const files = fs
    .readdirSync(sources)
    .sort()
    .map((name) => path.join(sources, name));
  for (const file of [__filename, ...files])
    hash.update(`${path.basename(file)}\n`).update(fs.readFileSync(file));
  const mark = path.join(sdk, SDK_MARK);
  hash.update(hasSdk(sdk) ? fs.readFileSync(mark) : 'no SDK');
  return hash.digest('hex');
}

/** Ends the program that runs, and says whether one did. The hub goes on. */
function stop(program) {
  if (!fs.existsSync(program)) return false;
  const r = spawnSync(program, ['--stop'], {
    encoding: 'utf8',
    timeout: STOP_MS,
  });
  if (r.status === 1 || r.error?.code === 'ETIMEDOUT')
    throw new Error(
      `the one that runs does not end. End ${PROGRAM} in the Task Manager`
    );
  // One that Windows does not let start does not run either.
  return r.status === 0 && r.stdout.startsWith('ended');
}

/** Throws when Windows does not let it start. It shows nothing: it only looks at the screens. */
function tryIt(program) {
  const r = spawnSync(program, ['--check'], {
    encoding: 'utf8',
    timeout: TRIAL_MS,
  });
  if ([0, 1, 2].includes(r.status)) return;
  throw new Error(
    `Windows does not let the new program start (${r.error?.message ?? `exit code ${r.status}`}). ` +
      'A virus scanner or a policy of your company can be the reason'
  );
}

const readIf = (file) =>
  fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : undefined;

/**
 * Makes the program the one of `version`, after an install and after a rollback. It is compiled next to the one that is in
 * use, so when that fails nothing has changed. One that runs is ended, replaced and started again. Nothing is started that
 * did not run.
 *
 * @param home ~/.m-control
 * @param whileBusy of launch.js
 */
function follow(home, version, whileBusy) {
  const sources = path.join(version, 'apps', 'kiosk', 'src');
  if (process.platform !== 'win32' || !fs.existsSync(sources)) return;
  const folder = path.join(home, 'window');
  const sdk = path.join(folder, 'sdk');
  fs.mkdirSync(folder, { recursive: true });
  // Not the path that a tool for versions of Node gives to one terminal only.
  const node = fs.realpathSync.native(process.execPath);
  if (readIf(path.join(folder, 'node.txt')) !== node)
    fs.writeFileSync(path.join(folder, 'node.txt'), node);

  const program = path.join(folder, PROGRAM);
  const mark = path.join(folder, 'made-from.txt');
  const wanted = hashOf(sources, sdk);
  if (fs.existsSync(program) && readIf(mark) === wanted) return;

  const next = path.join(folder, 'next');
  fs.rmSync(next, { recursive: true, force: true });
  fs.mkdirSync(next);
  try {
    compile(sources, sdk, next);
    tryIt(path.join(next, PROGRAM));
    const ran = stop(program);
    try {
      fs.rmSync(mark, { force: true });
      // The program comes last: with only new DLLs the old one still looks after the hub.
      for (const name of [...dllsIn(next), PROGRAM])
        whileBusy(() =>
          fs.renameSync(path.join(next, name), path.join(folder, name))
        );
      fs.writeFileSync(mark, wanted);
    } finally {
      if (ran)
        spawn(program, ['--after-switch'], {
          cwd: folder,
          detached: true,
          stdio: 'ignore',
        })
          .on('error', (err) =>
            console.error(`WARN ${PROGRAM} did not start: ${err.message}`)
          )
          .unref();
    }
  } finally {
    fs.rmSync(next, { recursive: true, force: true, maxRetries: 5 });
  }
  console.log(
    hasSdk(sdk)
      ? 'OK The window and the autostart are ready'
      : 'OK The autostart is ready. There is no window for a second screen, because the WebView2 SDK is not here.\n' +
          '   To have the window too: scripts\\install.ps1 -Window yes'
  );
}

module.exports = { compile, follow };

if (require.main === module) {
  const [folder, sdk, define] = process.argv.slice(2);
  const sources = path.resolve(__dirname, '../../apps/kiosk/src');
  try {
    compile(sources, path.resolve(sdk), path.resolve(folder), define);
  } catch (err) {
    console.error(`The window was not made: ${err.message}`);
    process.exitCode = 1;
  }
}
