// Installs this checkout as a version of its own, next to the one before it
// (ADR-0016). install.ps1 and install.sh call it, so that an install works the
// same in Windows PowerShell 5.1, PowerShell 7 and bash. Start one of those: they
// also check Node and pnpm first.
//
//   node scripts/install.mjs    build this commit, install it, and switch to it
//     --with-webview2[=<file>]  fetch the WebView2 SDK too, for the window on Windows. The user has to have said yes:
//                               install.ps1 asks. <file> is where the package is kept, for CI
//
// It builds by itself, and looks at the commit before the build, after it and after
// the copy. So a version is never put together from two commits, also when an agent
// switches the branch meanwhile, and an old build is never installed.
//
// ~/.m-control/
//   mctl.js, mctl.cmd, mm.cmd    launchers; the path never changes
//   app/launch.js                runs a file of the current version
//   app/current.json             { current, previous }
//   app/<version>-<commit>/      apps/{mctl,hub}/dist/bundle, apps/hook, tools, install.json
//
// The order is what makes it safe to interrupt. A version is copied in full, and its
// mctl and its hub are tried, before current.json names it. install.json is its last
// file, and no file of an installed version is ever changed. Running it again finishes
// the job. The hub that runs is replaced last, by after-switch.js of the new version.
// One install runs at a time, and no rollback meanwhile: see takeLock().

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import launcher from './launcher/launch.js';
import { runPnpm } from './run-pnpm.mjs';
import {
  findCheckouts,
  findCheckoutSettings,
  unregisterCheckouts,
  userHome,
} from './unregister-checkouts.mjs';

const isWindows = process.platform === 'win32';
const repoRoot = fileURLToPath(new URL('..', import.meta.url));

const home = join(userHome(), '.m-control');
const app = join(home, 'app');
const configPath = join(home, 'config.json');

const MCTL = 'apps/mctl/dist/bundle';
const HUB = 'apps/hub/dist/bundle';
const BUNDLES = [MCTL, HUB];
const LAUNCHER = 'scripts/launcher';
const WINDOW = 'apps/kiosk/src';
/** What an agent runs for a hook. It is one file, and no build makes it. */
const HOOK = 'apps/hook/report.js';

/** What a version is made from. Changes here must be committed first. */
const SOURCES = [
  'apps',
  'packages',
  LAUNCHER,
  'tools',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
];

class InstallError extends Error {}

const ok = (message) => console.log(`OK ${message}`);

function git(...args) {
  const r = spawnSync('git', args, {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) {
    throw new InstallError(
      `git ${args[0]} failed: ${r.error?.message ?? r.stderr.trim()}\n` +
        `m-control is installed from a git checkout, because a version is named after its commit.`
    );
  }
  return r.stdout;
}

/** `0.3.0-1a2b3c4`. The commit tells apart two installs between releases. */
function versionName() {
  const { version } = JSON.parse(
    readFileSync(join(repoRoot, 'package.json'), 'utf-8')
  );
  return `${version}-${git('rev-parse', '--short=7', 'HEAD').trim()}`;
}

/** Fails while a fault can still be fixed without having changed anything. */
function check() {
  const changes = git(
    'status',
    '--porcelain',
    '--untracked-files=all',
    '--',
    ...SOURCES.filter((source) => existsSync(join(repoRoot, source)))
  ).trimEnd();
  if (changes) {
    throw new InstallError(
      `The checkout has changes that are not committed:\n${changes}\n` +
        'A version is named after its commit, so commit or stash them first. Nothing was changed.'
    );
  }
  try {
    if (existsSync(configPath)) findCheckouts(configPath);
  } catch (err) {
    throw new InstallError(`${err.message}\nNothing was changed.`);
  }
}

/** Fails when the checkout is not what `name` was made for any more. */
function checkUnchanged(name) {
  let now;
  try {
    check();
    now = versionName();
  } catch (err) {
    now = err.message;
  }
  if (now !== name) {
    throw new InstallError(
      `The checkout changed while ${name} was built and copied. Now it is:\n${now}\n` +
        'What was installed before stays as it was. Run the installer again.'
    );
  }
}

function build() {
  for (const args of [['install', '--frozen-lockfile'], ['build']]) {
    console.log(`\npnpm ${args.join(' ')}`);
    const r = runPnpm(args, { cwd: repoRoot, stdio: 'inherit' });
    if (r.status !== 0) {
      throw new InstallError(
        `pnpm ${args[0]} failed (${r.error?.message ?? `exit ${r.status ?? r.signal}`}). Nothing was changed.`
      );
    }
  }
  console.log('');
}

/** Everything below a folder that is no folder itself. It does not follow a link. */
const entriesOf = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => join(entry.parentPath, entry.name))
    // Not the kind that readdir gives: on Windows, that is a link for other things too.
    .map((file) => ({
      name: relative(dir, file),
      isFile: lstatSync(file).isFile(),
    }));

/** Every file of the new version: its path there -> where it comes from. */
function versionFiles() {
  const files = new Map(
    ['after-switch.js', 'window.js'].map((name) => [
      name,
      join(repoRoot, LAUNCHER, name),
    ])
  );
  for (const folder of BUNDLES) {
    const bundle = join(repoRoot, folder);
    if (!existsSync(join(bundle, 'index.js'))) {
      throw new InstallError(
        `pnpm build left nothing in ${bundle}. Nothing was changed.`
      );
    }
    // The whole folder: ncc can write more than index.js.
    for (const { name, isFile } of entriesOf(bundle))
      if (isFile) files.set(join(folder, name), join(bundle, name));
  }
  // A version has the sources of the window, and each computer makes the program: see launcher/window.js.
  for (const file of git('ls-files', '-z', '--', 'tools', WINDOW, HOOK).split(
    '\0'
  )) {
    // tools/<category>/<id>/test/
    if (file !== '' && file.split('/')[3] !== 'test')
      files.set(file, join(repoRoot, file));
  }
  return files;
}

const sha256 = (file) =>
  createHash('sha256').update(readFileSync(file)).digest('hex');

/**
 * True when every file is as it was installed. install.json has their hashes, so
 * this also works for a version of another commit.
 */
function isWhole(dir) {
  try {
    const { version, files } = JSON.parse(
      readFileSync(join(dir, 'install.json'), 'utf-8')
    );
    return (
      version === basename(dir) &&
      Object.entries(files).every(
        ([file, hash]) => sha256(join(dir, file)) === hash
      )
    );
  } catch {
    // A file is missing, or install.json is damaged itself.
    return false;
  }
}

/**
 * True when every file is there and holds what this checkout has, and the bundles have no link
 * and no other file: the trial of the hub refuses such a page, so this version could not be
 * installed again. A rollback does not ask for that. It tries nothing, and has to work when
 * something is wrong.
 */
function isIntact(dir, files) {
  return (
    [...files].every(([file, from]) => {
      const installed = join(dir, file);
      return (
        existsSync(installed) &&
        readFileSync(installed).equals(readFileSync(from))
      );
    }) &&
    BUNDLES.every((folder) =>
      entriesOf(join(dir, folder)).every(
        ({ name, isFile }) => isFile && files.has(join(folder, name))
      )
    )
  );
}

/**
 * True for a folder that an interrupted install left: install.json is its last file,
 * so it was never in use. A version that current.json names was, whatever is missing
 * now, and when current.json is damaged it could be any of them.
 */
function isLeftover(version, { current, previous, damaged }) {
  return (
    !damaged &&
    ![current, previous].includes(version) &&
    !existsSync(join(app, version, 'install.json'))
  );
}

/**
 * Copies the version, unless it is there already. A damaged one is left alone,
 * because it can be in use: the repaired copy gets a name of its own.
 */
function copyVersion(name, files, before) {
  let version = name;
  for (let n = 2; existsSync(join(app, version)); n++) {
    if (isLeftover(version, before)) break;
    if (isWhole(join(app, version)) && isIntact(join(app, version), files)) {
      checkUnchanged(name);
      ok(`Version ${version} is already installed`);
      return version;
    }
    console.log(
      `WARN ${join(app, version)} is damaged; installing another copy`
    );
    version = `${name}-${n}`;
  }

  const dir = join(app, version);
  rmSync(dir, { recursive: true, force: true }); // left by an interrupted install
  try {
    const hashes = {};
    for (const [file, from] of files) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      copyFileSync(from, join(dir, file));
      hashes[file.replaceAll('\\', '/')] = sha256(from);
    }
    checkUnchanged(name);
    const info = {
      formatVersion: 1,
      version,
      installedAt: new Date().toISOString(),
      files: hashes,
    };
    writeFileSync(join(dir, 'install.json'), JSON.stringify(info, null, 2), {
      flush: true,
    });
  } catch (err) {
    // On a full disk, the next try needs the space.
    rmSync(dir, { recursive: true, force: true });
    if (err instanceof InstallError) throw err;
    throw new InstallError(
      `Cannot copy version ${version} (${err.message}).\n` +
        'What was installed before stays as it was. Run the installer again.',
      { cause: err }
    );
  }
  ok(`Copied version ${version} to ${dir}`);
  return version;
}

/** Far more than a start needs, also the first one under a virus scanner. */
const TRIAL_MS = 30_000;

/**
 * Throws unless `script`, the `mctl` or the `hub` of a version, runs and says that it is
 * that version. Nothing is current by then that was not before, or it is taken back.
 */
function tryVersion(name, script, version) {
  const argument = name === 'hub' ? '--check' : '--version';
  const r = spawnSync(process.execPath, [script, argument], {
    encoding: 'utf8',
    timeout: TRIAL_MS,
    killSignal: 'SIGKILL',
  });
  if (r.status === 0 && r.stdout.startsWith(`${name} ${version}\n`)) return;
  const said =
    `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() || 'It said nothing.';
  const how =
    r.error?.code === 'ETIMEDOUT'
      ? `gave no answer within ${TRIAL_MS / 1000} seconds`
      : `does not start (${r.error?.message ?? `exit code ${r.status ?? r.signal}`})`;
  throw new InstallError(
    `The ${name} of version ${version} ${how}:\n${said}\n` +
      'What was installed before stays as it was. Run the installer again. When that does ' +
      `not help, this shows more:\n  node "${script}" ${argument}`
  );
}

/**
 * What current.json says, or nothing when there is none. A damaged one names no
 * version, and this install replaces it. One that cannot be read at all is an error.
 */
function currentPointer() {
  const file = join(app, 'current.json');
  if (!existsSync(file)) return {};
  try {
    return launcher.readPointer(app);
  } catch (err) {
    if (err.code !== undefined) throw err;
    console.log(
      `WARN ${file} is damaged and gets replaced; there is no version to roll back to`
    );
    return { damaged: true };
  }
}

/**
 * The version that a rollback should lead to: the last one that is whole. When there
 * is none, there is no previous version: a rollback that says so is better than one
 * that switches to a version which does not work.
 */
function previousOf(version, { current, previous }) {
  for (const candidate of [current, previous]) {
    if (typeof candidate !== 'string' || candidate === version) continue;
    const dir = join(app, candidate);
    if (isWhole(dir)) return candidate;
    if (existsSync(dir)) {
      console.log(
        `WARN ${candidate} is damaged, so 'mctl rollback' will not go back to it`
      );
    }
  }
  return undefined;
}

/** Writes a file only when it differs: cmd.exe reads a .cmd while it runs it. */
function update(file, content, mode) {
  if (existsSync(file) && readFileSync(file, 'utf-8') === content) return;
  launcher.replaceFile(file, content);
  if (mode) chmodSync(file, mode);
}

/** Read before the last look at the commit, like the files of the version. */
function readLaunchers() {
  const read = (name) => readFileSync(join(repoRoot, LAUNCHER, name), 'utf-8');
  return { launch: read('launch.js'), mctl: read('mctl.js') };
}

function installLaunchers({ launch, mctl }) {
  // mctl.js needs launch.js, so it comes second.
  update(join(app, 'launch.js'), launch);
  update(join(home, 'mctl.js'), mctl);

  if (isWindows) {
    const command =
      '@echo off\r\nnode "%USERPROFILE%\\.m-control\\mctl.js" %*\r\n';
    for (const name of ['mctl', 'mm'])
      update(join(home, `${name}.cmd`), command);
    ok(`Commands: mctl and mm in ${home}`);
    return;
  }
  const bin =
    process.env.M_CONTROL_BIN_DIR || join(userHome(), '.local', 'bin');
  mkdirSync(bin, { recursive: true });
  const command = `#!/usr/bin/env bash\nexec node "${join(home, 'mctl.js')}" "$@"\n`;
  for (const name of ['mctl', 'mm']) update(join(bin, name), command, 0o755);
  ok(`Commands: mctl and mm in ${bin}`);
}

/**
 * Makes the version current, and returns the one that was. When mctl does not work
 * with it, everything that was there before comes back.
 */
function switchTo(version, launchers, before) {
  const previous = previousOf(version, before);
  const saved = [
    join(home, 'mctl.js'),
    join(app, 'launch.js'),
    join(app, 'current.json'),
  ].map((file) => [file, existsSync(file) ? readFileSync(file) : undefined]);
  try {
    if (before.current !== version || before.previous !== previous) {
      launcher.writePointer(app, { current: version, previous });
    }
    installLaunchers(launchers);
    tryVersion('mctl', join(home, 'mctl.js'), version);
  } catch (err) {
    for (const [file, content] of saved) {
      if (content === undefined) rmSync(file, { force: true });
      else launcher.replaceFile(file, content);
    }
    throw err;
  }
  if (before.current === version) {
    ok(`Version ${version} was the current one already`);
  } else {
    // The one that a rollback goes back to, which is not always the last one.
    const back = previous ? ` (before: ${previous})` : '';
    ok(`Switched to ${version}${back}`);
  }
  return before.current;
}

function updateConfig() {
  if (!existsSync(configPath)) {
    const mctl = join(home, 'mctl.js');
    const r = spawnSync(process.execPath, [mctl, 'init'], {
      cwd: home,
      encoding: 'utf8',
    });
    if (r.status !== 0) {
      throw new InstallError(`mctl init failed:\n${r.stdout}${r.stderr}`);
    }
    ok(`Config created: ${configPath}`);
    return;
  }
  const removed = unregisterCheckouts(configPath);
  for (const root of removed)
    ok(`Took the tools of a checkout out of paths.toolsRoots: ${root}`);
  if (removed.length === 0) ok(`Config left as it is: ${configPath}`);
  for (const key of findCheckoutSettings(configPath)) {
    console.log(
      `WARN ${key} in the config holds a path in a checkout of m-control, so it changes with the branch.\n` +
        `     Take out what m-control brings itself (its tools and their specs), and keep your files outside of the checkout.`
    );
  }
}

/**
 * Gets what the window is compiled with. Without it everything else works, so a download that fails, or that is not the
 * expected file, stops nothing. In PowerShell, which uses the proxy of a company and can check a signature.
 */
function fetchSdk({ kept }) {
  if (!isWindows) return;
  // The modules of PowerShell 7 break 5.1, and it finds its own. The name can have any case here.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !/^PSModulePath$/i.test(key))
  );
  const r = spawnSync(
    join(
      process.env.SystemRoot ?? 'C:\\Windows',
      'System32/WindowsPowerShell/v1.0/powershell.exe'
    ),
    [
      ...['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'RemoteSigned'],
      ...['-File', join(repoRoot, 'scripts', 'kiosk-sdk.ps1')],
      ...['-Folder', join(home, 'window', 'sdk'), '-Yes'],
      ...(kept ? ['-Package', kept] : []),
    ],
    { stdio: 'inherit', env }
  );
  if (r.status !== 0) {
    console.log(
      'WARN The WebView2 SDK could not be used, see above. Everything else is installed.\n' +
        '     To try again: scripts\\install.ps1 -Window yes'
    );
  }
}

/**
 * Deletes every version but the current one, the previous one and `last`: the one
 * that was current until now, whose tools can still be running. A folder is
 * renamed first: that fails as a whole while it is in use, so no version is ever
 * half deleted under its own name.
 */
function removeOldVersions(last) {
  const { current, previous } = launcher.readPointer(app);
  for (const entry of readdirSync(app, { withFileTypes: true })) {
    const { name } = entry;
    if ([current, previous, last].includes(name)) continue;
    const path = join(app, name);
    try {
      if (entry.isDirectory()) {
        const old = name.startsWith('.old-') ? path : join(app, `.old-${name}`);
        if (old !== path) {
          rmSync(old, { recursive: true, force: true });
          renameSync(path, old);
        }
        rmSync(old, { recursive: true, force: true });
        if (!name.startsWith('.old-')) ok(`Removed the old version ${name}`);
      } else if (name.endsWith('.tmp')) {
        rmSync(path);
      }
    } catch (err) {
      console.log(
        `WARN ${name} is in use (${err.code}). The next install removes it.`
      );
    }
  }
}

async function install(sdk) {
  if (!(await launcher.takeLock(app))) throw new InstallError(launcher.LOCKED);
  check();
  const name = versionName();
  build();
  checkUnchanged(name);
  const files = versionFiles();
  const launchers = readLaunchers();
  mkdirSync(app, { recursive: true });
  const before = currentPointer();
  const version = copyVersion(name, files, before);
  tryVersion('mctl', join(app, version, MCTL, 'index.js'), version);
  tryVersion('hub', join(app, version, HUB, 'index.js'), version);
  const last = switchTo(version, launchers, before);
  try {
    updateConfig();
  } catch (err) {
    throw new InstallError(
      `${err.message}\nVersion ${version} is installed and current, but the config was not updated. ` +
        'Fix it, then run the installer again.'
    );
  }
  // Earlier installers copied an unused config template here.
  rmSync(join(home, 'config.template.json'), { force: true });
  if (sdk) fetchSdk(sdk);
  launcher.afterSwitch(app, version);
  removeOldVersions(last);
}

const [option, ...more] = process.argv.slice(2);
const asked = /^--with-webview2(?:=(.+))?$/.exec(option ?? '');
if ((option !== undefined && !asked) || more.length > 0) {
  console.error('Usage: node scripts/install.mjs [--with-webview2[=<file>]]');
  process.exit(2);
}
try {
  await install(asked ? { kept: asked[1] } : undefined);
} catch (err) {
  // Anything else is a bug or a full disk, and its stack helps.
  console.error(
    `FAIL ${err instanceof InstallError ? err.message : err.stack}`
  );
  process.exitCode = 1;
}
