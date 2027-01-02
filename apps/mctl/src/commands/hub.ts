import {
  ForeignHub,
  HubAnswer,
  HubDevice,
  HubDevicesAnswer,
  HubRecord,
  HubStatus,
  Installation,
  SET_FOR_DEMO,
  askHub,
  askHubForDevices,
  askHubForSecret,
  describeInstallation,
  findHubProcess,
  hubDevicesFile,
  hubLogFile,
  hubRecordFile,
  hubStateDir,
  hubStderrFile,
  isHubLockHeld,
  isHubProcess,
  markHubStopped,
  noteHubStop,
  readHubRecord,
  removeHubDevice,
  showDemo,
  whyNotThisFolder,
  withDemoCommands,
} from '@m-control/core';
import { ChildProcess, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { findRoot } from '../installation';
import {
  find,
  pagesWere,
  removedWith,
  sameIds,
  shortId,
  tableOf,
  wasSignedOut,
} from './hub-devices';
import { timesOf, tryProgram } from './hub-hooks';
import {
  type Asked,
  askedWith,
  runHookSettings,
  thisMachine,
} from './hub-hooks-settings';
import {
  isAddressHere,
  openInBrowser,
  removeOpenFile,
  writeOpenFile,
} from './hub-open';

/**
 * mctl hub start|stop|status|open|devices|hooks. The hub is a process of its own: this file starts it and
 * talks to it through the local channel, and never imports it (ADR-0015). It loads no zod.
 *
 * Every wait below has a limit, and says what it waited for.
 */
const START_MS = 15_000;
const STOP_MS = 10_000;
/** Whoever cancels does not want to wait. */
const CANCEL_MS = 500;
/** After a forced end the system needs a moment. */
const KILL_MS = 5_000;
/** What `status` gives a demo hub to say that it runs too. One that hangs must not hold it up. */
const DEMO_MS = 500;
/** How long `open`, `devices` and `hooks` wait for a hub that starts or stops at this moment. */
const OPEN_MS = 3_000;
/** The exit code of a hub that found another one in its place. */
const OTHER_HUB = 3;
/** What `start` lets the file with the last words of a hub grow to. */
const MAX_STDERR_BYTES = 1024 * 1024;

const USAGE = `Usage:
  mctl hub start    Start the hub of this mctl, and wait until it answers
  mctl hub stop     Stop the hub
  mctl hub status   Show whether a hub runs, and which one
  mctl hub open     Open the dashboard in your browser, and sign that browser in
  mctl hub devices  Show which browsers are signed in, and when each was last here

  mctl hub hooks try   Run the program for the hooks of an agent, and say whether its event
                       reaches the hub and how long it takes. It changes nothing
  mctl hub hooks status    Show whether Claude Code has the hooks of m-control in its settings
  mctl hub hooks install   Write them there, after a copy of the file. They tell the hub at once when
                           a session asks you something
  mctl hub hooks remove    Take them out, and the old ones of agent-status too
                           Each of the three with --profile=<label>, for one profile of the config alone

  mctl hub devices remove <id> [<id> ...]   Sign these browsers out, at once. The first four
                                            characters of an id are enough

  mctl hub open --at=<address>   The same, for the page of a dev server on this machine
  mctl hub open --no-browser     Open nothing. Print the file that leads a browser there

  mctl hub start --demo   A second hub, next to the real one, whose sessions are made up.
                          Also with stop, status, open and devices. Without --demo they mean the real one
  mctl hub start --demo=<scene>   The same, and choose what it shows, such as twenty or every-status`;

interface Copy extends Installation {
  hubFile: string;
  /** Of the hub that the command is about: that of the demo with `--demo`. */
  stateDir: string;
  /** Of the real hub, also with `--demo`. */
  realStateDir: string;
  /** What was given: `--demo` or `--demo=<scene>`. undefined: the command is about the real hub. */
  demo: string | undefined;
}

/**
 * With `--demo`, this command is about the demo hub. It is set once, before anything is printed, so
 * that no message can lead somebody from the demo to a command that ends the real hub.
 */
let isDemo = false;
const forThisHub = (message: string) =>
  isDemo ? withDemoCommands(message) : message;
/** For a sentence that has to say which of the two it means. */
const hubName = () => (isDemo ? 'demo hub' : 'hub');

const say = (message: string): void => console.log(forThisHub(message));
/** Prints what went wrong, and gives the exit code. */
function fail(message: string): number {
  console.error(forThisHub(message));
  return 1;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (err: unknown) =>
  err instanceof Error ? err.message : String(err);

/** True for two spellings of one folder too. */
function isSameFolder(a: string, b: string): boolean {
  const real = (folder: string) => {
    const name = fs.existsSync(folder)
      ? fs.realpathSync.native(folder)
      : path.resolve(folder);
    return process.platform === 'win32' ? name.toLowerCase() : name;
  };
  return real(a) === real(b);
}

const addressOf = ({ port }: HubStatus) =>
  port === null ? 'not listening yet' : `http://127.0.0.1:${port}`;
const nameOf = ({ version, root }: Pick<HubStatus, 'version' | 'root'>) =>
  `${version} (${root})`;

const NO_ROOT =
  'This mctl was copied on its own, so it has no hub. Run the installer again, or use the mctl of a checkout.';
const IS_DEMO = /^--demo(?:=|$)/;

export async function runHub(given: string[]): Promise<number> {
  isDemo = false;
  const [demo, ...more] = given.filter((arg) => IS_DEMO.test(arg));
  const args = given.filter((arg) => !IS_DEMO.test(arg));
  const settings = args[0] === 'hooks' ? askedWith(args.slice(1)) : undefined;
  if (settings) return hookSettings(settings, demo !== undefined);
  const command = args.join(' ');
  const commands: Record<string, (copy: Copy) => Promise<number>> = {
    start,
    stop,
    status,
    // For scripts/launcher/ only, so people are not told. The second is for a version from
    // before there was a hub, which cannot do it itself.
    'start --after-switch': (copy) => afterSwitch(copy, true),
    'stop --after-switch': (copy) => afterSwitch(copy, false),
  };
  const run = Object.hasOwn(commands, command)
    ? commands[command]
    : (openWith(args) ?? devicesWith(args) ?? hooksWith(args));
  // A scene is for `start` alone, and a switch of the version is never about the demo.
  const isDemoRight =
    demo === undefined ||
    (more.length === 0 &&
      !args.includes('--after-switch') &&
      (demo === '--demo' || command === 'start'));
  if (run === undefined || !isDemoRight) return fail(USAGE);
  isDemo = demo !== undefined;

  const root = findRoot();
  if (root === null) return fail(NO_ROOT);
  const copy = describeInstallation(root);
  const realStateDir = hubStateDir(copy.kind);
  const stateDir = hubStateDir(copy.kind, process.env, isDemo);
  const hubFile = path.join(root, 'apps/hub/dist/bundle/index.js');
  try {
    // Before a demo there is asked, changed or shown. `start` and a switch of the version look by
    // themselves: the one has more to say, and the other says nothing.
    const looksItself = command === 'start' || args.includes('--after-switch');
    if (!isDemo && !looksItself && isOfOtherKind(stateDir))
      return fail(otherKind(stateDir));
    return await run({ ...copy, hubFile, stateDir, realStateDir, demo });
  } catch (err) {
    return fail(
      `'mctl hub ${command}' failed: ${messageOf(err)}\n${useOfFolder(stateDir)}`
    );
  }
}

const useOfFolder = (stateDir: string) =>
  `The state folder is ${stateDir}. Correct it, or the variable M_CONTROL_STATE_DIR if you have set it.`;

/**
 * What to do about a program that has the place of the hub and did not prove to be it. It
 * claims only what the system shows.
 */
function foreignHub(stateDir: string, { orHub }: ForeignHub): string {
  const place = `(The state folder is ${stateDir}.)`;
  const ending = `Then run: mctl hub start\n${place}`;
  if (orHub === null) {
    return (
      `Another program has taken the place of your hub. It is not your hub: it could not prove that it is.\n` +
      `mctl has told it nothing and has ended nothing.\n` +
      `No hub of yours runs, and none can start while that program runs.\n` +
      `Most likely another user of this computer has started it. Sign that user out, or restart the computer.\n${ending}`
    );
  }
  const { is, pid } = orHub;
  const kill =
    process.platform === 'win32' ? `taskkill /F /PID ${pid}` : `kill ${pid}`;
  if (is === 'unwritten' && pid !== undefined) {
    return (
      `Most likely this is your own hub. It could not prove it, because it cannot write hub.json into its state folder.\n` +
      `mctl has ended nothing.\n` +
      `Make that folder writable, or make room on its disk. Then run: mctl hub status\n` +
      `Or end it yourself: ${kill}\n${place}`
    );
  }
  const start =
    `A program has the place of your hub, and it could not prove that it is your hub.\n` +
    `mctl has told it nothing and has ended nothing. While it runs, no other hub can start.\n`;
  if (is === 'administrator') {
    return (
      `${start}Your user may not talk to it, so most likely it is a hub that was started as administrator (root).\n` +
      `End it as administrator too, with M_CONTROL_STATE_DIR set to ${isDemo ? path.dirname(stateDir) : 'the state folder'}: mctl hub stop\n${ending}`
    );
  }
  const which =
    pid === undefined
      ? 'Look for a node process with\n  apps/hub in its command line, and end it yourself.'
      : `That would be process ${pid}. If this is a\n` +
        `  node process with apps/hub in its command line, end it yourself: ${kill}`;
  const hub = {
    older: `from before this version of m-control. ${which}`,
    hanging: `that hangs, or that was started as administrator. ${which}`,
    unwritten:
      'that cannot write hub.json into its state folder. Make that\n' +
      '  folder writable, or make room on its disk. Then run: mctl hub status',
  }[is];
  return (
    `${start}It is one of these:\n` +
    `- A hub of yours ${hub}\n` +
    `- A program of another user of this computer. Sign that user out, or restart the computer.\n${ending}`
  );
}

// ---------------------------------------------------------------------------
// start
// ---------------------------------------------------------------------------

/**
 * What went wrong when this hub started, although it runs. Whoever starts one gets told without
 * asking, and `status` says it for as long as that hub runs.
 */
function sayWhatWasWrong(hub: HubStatus, stateDir: string): void {
  if (hub.store?.replaced) {
    say(
      `The store of the hub was damaged when this hub started, so it began an empty one.\n` +
        `Lost is the record of which devices were added and what they did, and nothing else. What a device\n` +
        `had sent in the last day could be done a second time, if it sends that again.\n` +
        `The old file is ${hub.store.replaced}`
    );
  }
  if (hub.lostDevices) {
    say(
      `The list of devices was damaged when this hub started, so it began a new one.\n` +
        `Every browser has to sign in again. The old file is ${hub.lostDevices}`
    );
  }
  sayDevicesFault(hub, stateDir);
  if (hub.configNotUsed) {
    say(
      `The config was not used: when this hub started, it could not use it. So it reads only one config folder\n` +
        `of each agent. What is wrong: mctl doctor\n` +
        `After you have corrected it: mctl hub stop, then mctl hub start`
    );
  }
  if (hub.claudeFolderNotRead) {
    say(
      `One folder of Claude Code is not read: CLAUDE_CONFIG_DIR was set when this hub started, and the config does\n` +
        `not name that folder. The sessions there are not shown, also when one of them waits for you.\n` +
        `To see them, add an entry with that folder as its "dir" to the profiles of Claude Code in the config. It has\n` +
        `to be on this computer. Then: mctl hub stop, then mctl hub start`
    );
  }
}

/** Such a hub knows no browser, and one that is signed in is in the file all the same. */
function sayDevicesFault(hub: HubStatus, stateDir: string): void {
  if (hub.devicesFault) {
    say(
      `The list of devices could not be opened when this hub started (${hub.devicesFault}): ${hubDevicesFile(stateDir)}\n` +
        `It was not changed. Until the hub is started again, it knows no browser, and none can sign in.\n` +
        `When no other program has the file: mctl hub stop, then mctl hub start`
    );
  }
}

/** The hub that is there already: whether that is what the user wants. */
async function alreadyThere(copy: Copy, hub: HubStatus): Promise<number> {
  // One that has no state yet: with some, `start` has seen it before.
  if (isOfOtherKind(copy.stateDir, { outcome: 'answered', status: hub }))
    return fail(otherKind(copy.stateDir));
  if (isSameFolder(hub.root, copy.root)) {
    const [, scene] = /^--demo=(.*)$/s.exec(copy.demo ?? '') ?? [];
    if (scene !== undefined) {
      const answer = await showDemo(copy.stateDir, { scene });
      if (answer.outcome !== 'shown')
        return fail(
          `The demo hub runs, and it shows what it did before. ` +
            ('message' in answer && answer.message
              ? answer.message
              : `It did not take the scene (${'reason' in answer ? answer.reason : answer.outcome}). Look with: mctl hub status`)
        );
    }
    say(
      `The ${hubName()} runs already: ${addressOf(hub)} (${hub.version})${isDemo ? `. ${MADE_UP}` : ''}`
    );
    sayWhatWasWrong(hub, copy.stateDir);
    return 0;
  }
  return fail(
    `Another hub runs with the same state folder: ${nameOf(hub)}.\n` +
      `Nothing was started. Run 'mctl hub stop' first, then start this one.`
  );
}

const NO_HOOKS_IN_DEMO =
  'A demo takes no hooks: its sessions are made up, and no agent is behind them.';
const MADE_UP = 'Its sessions are made up.';

/**
 * True when the place that this command is about has a hub of the other kind, or the state of one, as
 * with a wrong M_CONTROL_STATE_DIR. No command ends or opens that one. One that does not answer is told
 * by its folder.
 */
const isOfOtherKind = (stateDir: string, answer?: HubAnswer): boolean =>
  answer?.outcome === 'answered'
    ? Boolean(answer.status.demo) !== isDemo
    : whyNotThisFolder(stateDir, isDemo) !== undefined;

/** What to say then. `answer`: what it said, if it was asked. */
function otherKind(stateDir: string, answer?: HubAnswer): string {
  const correct = 'Correct M_CONTROL_STATE_DIR if you have set it.';
  if (!isDemo)
    return (
      `${stateDir} belongs to a demo hub, whose sessions are made up. It was left alone.\n` +
      `${correct} For the demo, ${SET_FOR_DEMO}, and use --demo.`
    );
  if (answer === undefined || answer.outcome === 'answered')
    return `The hub that runs in ${stateDir} is no demo. It was left alone.\n${correct}`;
  // It says nothing itself. No command is named: each would get `--demo`, and leave that hub alone.
  const is = {
    nobody: 'No hub runs there',
    silent: `A hub runs there, and it does not answer${'reason' in answer ? ` (${answer.reason})` : ''}`,
    unreachable: 'A hub runs there, and it cannot be reached',
    foreign:
      'A program has the place of that hub, and it could not prove that it is that hub',
  }[answer.outcome];
  return `${stateDir} has the state of a hub that is no demo.\n${is}. It was left alone.\n${correct}`;
}

const silentHub = (reason: string) =>
  `A hub runs, but it does not answer (${reason}).\n` +
  `'mctl hub stop' ends it. If it was started as administrator, do that as administrator too.`;

const unreachableHub = (stateDir: string) =>
  `A hub runs, but it cannot be reached: its files in ${stateDir} are gone, or it stands still.\n` +
  `'mctl hub stop' ends it. After that, 'mctl hub start' starts a new one.`;

async function start(copy: Copy): Promise<number> {
  if (!fs.existsSync(copy.hubFile)) {
    return fail(
      copy.kind === 'installed'
        ? `This version (${copy.version}) is damaged: ${copy.hubFile} is missing. Nothing was started. Run the installer again.`
        : `The hub was not built yet: ${copy.hubFile} does not exist. Run 'pnpm build' in ${copy.root}.`
    );
  }
  // The hub looks by itself too. Here it is before anything is written into that folder.
  const why = whyNotThisFolder(copy.stateDir, isDemo);
  if (why !== undefined) return fail(`${why}\nNothing was started.`);
  const { cancelled, done } = onCancel();
  try {
    return await waitForHub(copy, cancelled);
  } finally {
    done();
  }
}

async function waitForHub(
  copy: Copy,
  cancelled: Promise<'cancelled'>
): Promise<number> {
  const end = Date.now() + START_MS;
  const ask = async () => {
    const answer = await Promise.race([
      cancelled,
      askHub(copy.stateDir, 'status'),
    ]);
    if (answer !== 'cancelled') return { answer, isCancelled: false };
    // Once more: when it runs by now, another `start` can have told somebody so already.
    const limitMs = CANCEL_MS;
    return {
      answer: await askHub(copy.stateDir, 'status', { limitMs }),
      isCancelled: true,
    };
  };

  let { answer, isCancelled } = await ask();
  // Here and nowhere else, before the first way out: the file has a code in it. Not before the answer: it
  // can be the file of a hub that is left alone. And not later, when `open` can have written the next one.
  if (!isOfOtherKind(copy.stateDir, answer)) removeOpenFile(copy.stateDir);
  const stderrFile = hubStderrFile(copy.stateDir);
  try {
    fs.mkdirSync(path.dirname(stderrFile), { recursive: true });
    fs.accessSync(copy.stateDir, fs.constants.W_OK);
  } catch (err) {
    return fail(
      `The hub cannot write there: ${messageOf(err)}\n${useOfFolder(copy.stateDir)}`
    );
  }

  let attempt: Attempt | undefined;
  for (;;) {
    if (
      isCancelled &&
      (answer.outcome !== 'answered' || answer.status.phase !== 'running')
    ) {
      await attempt?.end();
      return fail('Cancelled. Nothing was started.');
    }
    if (answer.outcome === 'foreign' && !attempt?.isRunning()) {
      return fail(`${foreignHub(copy.stateDir, answer)}\nNothing was started.`);
    }
    // One that this command has started may take its time.
    if (answer.outcome === 'silent' && !attempt?.isRunning()) {
      return fail(silentHub(answer.reason));
    }
    if (answer.outcome === 'unreachable' && !attempt?.isRunning()) {
      return fail(unreachableHub(copy.stateDir));
    }
    if (answer.outcome === 'answered' && answer.status.phase === 'running') {
      const hub = answer.status;
      if (hub.pid !== attempt?.pid) {
        // Not left alone while it loads: when the other hub is stopped right now, it would
        // become the hub after all, long after this command has ended.
        await attempt?.end();
        return await alreadyThere(copy, hub);
      }
      say(
        `OK The ${hubName()} runs: ${addressOf(hub)} (${hub.version})${isDemo ? `. ${MADE_UP}` : ''}`
      );
      say(`   Log: ${hubLogFile(copy.stateDir)}`);
      sayWhatWasWrong(hub, copy.stateDir);
      return 0;
    }
    if (attempt?.failure) return fail(attempt.failure);
    if (Date.now() > end) {
      await attempt?.end();
      return fail(
        `The ${hubName()} did not start within ${START_MS / 1000} seconds, and nothing of it was left running.\n` +
          `Its log may say why: ${hubLogFile(copy.stateDir)}`
      );
    }
    if (answer.outcome === 'nobody' && !attempt?.isRunning()) {
      // The second time: it found another hub, which is on its way or has just ended too.
      if (attempt) await pause(250);
      attempt = new Attempt(copy, stderrFile);
    }
    await pause(25);
    ({ answer, isCancelled } = await ask());
  }
}

/** Why nothing can be written into a folder, or undefined when something can. */
function whyNotWritable(folder: string): string | undefined {
  const file = path.join(folder, `hub.probe-${process.pid}`);
  try {
    // Not an empty file: that one fits on a full disk.
    fs.writeFileSync(file, 'x'.repeat(4096));
    return undefined;
  } catch (err) {
    return messageOf(err);
  } finally {
    fs.rmSync(file, { force: true });
  }
}

/** For a hub that ended without a word. Its words can be lost for the same reason as it is. */
function noWords(copy: Copy): string {
  const why = whyNotWritable(path.dirname(hubLogFile(copy.stateDir)));
  return (
    `It said nothing${why ? `, probably because nothing can be written there: ${why}` : ''}.\n` +
    `Its log: ${hubLogFile(copy.stateDir)}\n` +
    `To see more, run it yourself: node "${copy.hubFile}"${isDemo ? ' --demo' : ''}`
  );
}

/**
 * Ctrl+C while `start` waits. The hub has a session of its own, so it does not get the signal,
 * and whoever cancels does not expect one that comes up later.
 */
function onCancel(): { cancelled: Promise<'cancelled'>; done(): void } {
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
  let listener = () => undefined as void;
  const cancelled = new Promise<'cancelled'>((resolve) => {
    listener = () => resolve('cancelled');
  });
  for (const signal of signals) process.on(signal, listener);
  return {
    cancelled,
    done: () => {
      for (const signal of signals) process.off(signal, listener);
    },
  };
}

/** One process that should become the hub. */
class Attempt {
  /** Why it is not going to run. Not set when another hub was faster. */
  failure: string | undefined;
  private readonly child: ChildProcess;
  private ended = false;

  constructor(
    private readonly copy: Copy,
    stderrFile: string
  ) {
    const tooLarge =
      fs.existsSync(stderrFile) &&
      fs.statSync(stderrFile).size > MAX_STDERR_BYTES;
    const stderr = fs.openSync(stderrFile, tooLarge ? 'w' : 'a', 0o600);
    const before = fs.fstatSync(stderr).size;
    const args = copy.demo === undefined ? [] : [copy.demo];
    this.child = spawn(process.execPath, [copy.hubFile, ...args], {
      // In no version and no checkout: Windows keeps a folder that somebody works in.
      cwd: copy.stateDir,
      // Absolute, because of the other working directory. A demo finds its own folder in it.
      env: process.env['M_CONTROL_STATE_DIR']
        ? { ...process.env, M_CONTROL_STATE_DIR: copy.realStateDir }
        : process.env,
      // A session of its own, and no console window on Windows.
      detached: true,
      windowsHide: true,
      // Nothing of the caller: whoever reads the output of `start` waits for its end. Windows
      // PowerShell 5.1 passes its output on in a way that Node cannot see: see the spec `cli`.
      stdio: ['ignore', 'ignore', stderr],
    });
    fs.closeSync(stderr);
    this.child.unref();
    this.child.once('error', (err) => {
      this.ended = true;
      this.failure = `The ${hubName()} cannot be started: ${err.message}. Is ${process.execPath} still there?`;
    });
    this.child.once('exit', (code, signal) => {
      this.ended = true;
      if (code === OTHER_HUB) return;
      const words = fs
        .readFileSync(stderrFile)
        .subarray(before)
        .toString('utf-8')
        .trim();
      this.failure =
        `The ${hubName()} did not start (${signal ?? `exit code ${code}`}).\n` +
        (words || noWords(copy));
    });
  }

  get pid(): number | undefined {
    return this.child.pid;
  }

  isRunning(): boolean {
    return !this.ended;
  }

  /** Ends the process that this command has started itself. */
  async end(): Promise<void> {
    if (this.ended) return;
    this.child.kill('SIGKILL');
    const end = Date.now() + KILL_MS;
    while (!this.ended && Date.now() < end) await pause(25);
    // It never was a hub for anybody, so the next `status` must not call this a crash.
    if (readHubRecord(this.copy.stateDir)?.pid === this.pid) {
      fs.rmSync(hubRecordFile(this.copy.stateDir), { force: true });
    }
  }
}

// ---------------------------------------------------------------------------
// stop
// ---------------------------------------------------------------------------

/**
 * Waits until the hub that had `pid` does not have the channel any more. False when it still
 * has it after `limitMs`.
 */
async function isGone(
  stateDir: string,
  pid: number | undefined,
  limitMs: number
): Promise<boolean> {
  const end = Date.now() + limitMs;
  for (;;) {
    const left = end - Date.now();
    const answer = await askHub(stateDir, 'status', {
      limitMs: Math.min(500, Math.max(50, left)),
    });
    if (answer.outcome === 'nobody') return true;
    // Somebody has started the next one meanwhile.
    if (answer.outcome === 'answered' && pid && answer.status.pid !== pid)
      return true;
    // Another program has the names now. A hub keeps them as long as its process lives.
    if (answer.outcome === 'foreign' && pid && !isRunning(pid)) return true;
    if (left <= 0) return false;
    await pause(25);
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/** Until the process has ended, or a second at most: it holds nothing any more by then. */
async function waitForProcess(pid: number): Promise<void> {
  for (let i = 0; i < 40 && isRunning(pid); i++) await pause(25);
}

/** For whatever looks after the hub. The hub is stopped all the same when it cannot be written. */
function writeDown(act: () => void): void {
  try {
    act();
  } catch (err) {
    console.error(
      `It could not be written down that you have stopped it (${messageOf(err)}), so the autostart can take this for a crash.`
    );
  }
}

async function stop({ stateDir }: Copy): Promise<number> {
  const first = await askHub(stateDir, 'status');
  // Not before that is known: the file can be the one of a hub that is left alone.
  if (!isOfOtherKind(stateDir, first)) {
    removeOpenFile(stateDir);
    writeDown(() => noteHubStop(stateDir));
  }
  const ended = await endHub(stateDir, first);
  if (ended === 'nobody') say(`No ${hubName()} runs.`);
  if (typeof ended === 'object') return fail(foreignHub(stateDir, ended));
  if (ended === 'failed') return 1;
  writeDown(() => markHubStopped(stateDir));
  return 0;
}

/**
 * Ends the hub of a state folder, and says how. "nobody": there was none. For a foreign one it
 * says nothing: the caller knows what else to say.
 *
 * @param given what the hub has just said, when the caller has asked it already
 */
async function endHub(
  stateDir: string,
  given?: HubAnswer
): Promise<'nobody' | 'ended' | 'failed' | ForeignHub> {
  const end = Date.now() + STOP_MS;
  // Only a hub that has proven itself is told to stop, or one that hangs.
  const first = given ?? (await askHub(stateDir, 'status'));
  if (first.outcome === 'nobody') return 'nobody';
  if (isOfOtherKind(stateDir, first)) {
    fail(otherKind(stateDir, first));
    return 'failed';
  }
  if (first.outcome === 'foreign') return first;
  const answer = await askHub(stateDir, 'stop', {
    limitMs: end - Date.now(),
    untilClosed: true,
  });
  if (answer.outcome === 'nobody') return 'nobody';
  if (answer.outcome === 'foreign') return answer;
  const pid =
    answer.outcome === 'answered'
      ? answer.status.pid
      : readHubRecord(stateDir)?.pid;
  if (await isGone(stateDir, pid, end - Date.now())) {
    if (answer.outcome === 'answered') await waitForProcess(answer.status.pid);
    say(`OK The ${hubName()} has stopped.`);
    return 'ended';
  }
  return (await endByForce(stateDir)) === 0 ? 'ended' : 'failed';
}

/**
 * What an install and a rollback do with the hub, when another version has become the current
 * one (ADR-0016): a hub of another version, or one that does not answer, makes way for the one
 * of this version. When none runs, none is started and nothing is said, whatever ran before.
 * Exits with 1 when the hub that should run now does not.
 *
 * A program that answers and does not prove to be the hub is left alone, and is no fault of the
 * switch: no hub that this version could have replaced ran.
 *
 * With `hasNext` false, the current version has no hub, and this is the `mctl` of the one before
 * it. Then the hub only ends.
 */
async function afterSwitch(copy: Copy, hasNext: boolean): Promise<number> {
  // Also one that hangs, which could not say that it is a demo and would be ended by force.
  if (isOfOtherKind(copy.stateDir)) return 0;
  const last = readHubRecord(copy.stateDir);
  const wasHeld = await isHubLockHeld(copy.stateDir, 250);
  const answer = await askHub(copy.stateDir, 'status');
  let isWanted = hasNext;
  const leaveAlone = (other: ForeignHub): number => {
    console.error(
      `${foreignHub(copy.stateDir, other)}\n` +
        (other.orHub
          ? 'No hub was replaced.'
          : 'So there was no hub to replace.') +
        ' The switch is done.'
    );
    return 0;
  };
  if (answer.outcome === 'foreign') return leaveAlone(answer);
  if (answer.outcome === 'answered') {
    const hub = answer.status;
    if (hub.demo) return 0;
    if (hasNext && isSameFolder(hub.root, copy.root)) return 0;
    if (hub.kind === 'checkout') {
      say(`The hub of a checkout runs and is left alone: ${nameOf(hub)}`);
      return 0;
    }
    // One that is stopping: the user has just said so.
    if (hub.phase === 'stopping') isWanted = false;
    if (isWanted)
      say(`The hub of ${hub.version} runs. It makes way for ${copy.version}.`);
  } else if (answer.outcome === 'nobody') {
    // One that ends while it is asked was running too. A clean stop takes the record away, so
    // that one was stopped by the user.
    const isLeft = isSameRecord(last, readHubRecord(copy.stateDir));
    if (!wasHeld || last === undefined || !isLeft) return 0;
  } else {
    say(
      `A hub runs and does not answer. It gets ${STOP_MS / 1000} seconds to end, then it is ended by force.`
    );
  }
  const ended = await endHub(copy.stateDir);
  if (typeof ended === 'object') return leaveAlone(ended);
  if (ended === 'failed') return 1;
  if (ended === 'nobody') say('The hub that ran has ended by itself.');
  return isWanted ? start(copy) : 0;
}

/**
 * The process of the hub that has the lock now, when it is certain. Linux knows by itself who
 * has the lock. On Windows it is the process of the record, when it has the name of that process
 * too: the record can be an old one. Never an id from somewhere else, and never the name alone,
 * because another user can take that. When the record is old and its id was given out again,
 * this is the wrong process on Windows: a known limit, see the spec `cli`.
 */
async function provenProcess(stateDir: string): Promise<number | undefined> {
  if (process.platform === 'linux') return findHubProcess(stateDir);
  const pid = readHubRecord(stateDir)?.pid;
  return pid && (await isHubProcess(stateDir, pid)) ? pid : undefined;
}

/** For a hub that does not end by itself. It ends nothing of which it is not sure. */
async function endByForce(stateDir: string): Promise<number> {
  const seconds = STOP_MS / 1000;
  const written = readHubRecord(stateDir)?.pid;
  const pid = await provenProcess(stateDir);
  if (pid === undefined) {
    return fail(
      `The hub has not stopped within ${seconds} seconds, and it is not certain which process it is` +
        `${written === undefined ? '' : ` (process ${written} is another one)`}.\n` +
        'Nothing was ended. Look for a node process with apps/hub in its command line, and end it yourself.'
    );
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch (err) {
    // It has ended just now, by itself. Windows frees its names a moment later than that, so
    // the proof above can still be there.
    if ((err as NodeJS.ErrnoException).code !== 'ESRCH') {
      return fail(
        `The hub has not stopped within ${seconds} seconds, and process ${pid} cannot be ended (${messageOf(err)}).\n` +
          'If it was started as administrator, run this as administrator too.'
      );
    }
  }
  if (!(await isGone(stateDir, pid, KILL_MS))) {
    return fail(
      `The hub is still there ${KILL_MS / 1000} seconds after process ${pid} was told to end. End it yourself.`
    );
  }
  await waitForProcess(pid);
  console.error(
    `The hub has not stopped within ${seconds} seconds, so process ${pid} was ended by force. ` +
      `This was no clean stop. Its log: ${hubLogFile(stateDir)}`
  );
  return 0;
}

// ---------------------------------------------------------------------------
// status
// ---------------------------------------------------------------------------

const isSameRecord = (a: HubRecord | undefined, b: HubRecord | undefined) =>
  a?.pid === b?.pid && a?.since === b?.since;

function notRunning(stateDir: string, last: HubRecord | undefined): number {
  say(`No ${hubName()} runs.`);
  if (last) {
    say(
      `The last one, ${nameOf(last)}, started at ${last.since} and did not stop cleanly:\n` +
        'it crashed, it was ended by force, or the computer was turned off.'
    );
    if (last.stopAsked)
      say('It was told to stop, so nothing starts it again by itself.');
    say(`Log: ${hubLogFile(stateDir)}`);
  }
  say(`Start it with: mctl hub start`);
  return 1;
}

/** The hub of this command, and in one line more a demo that somebody may have forgotten. */
async function status(copy: Copy): Promise<number> {
  // Both at once, so that a demo that hangs costs its limit at most.
  const [code, demo] = await Promise.all([
    describe(copy),
    isDemo ? undefined : askForDemo(copy),
  ]);
  if (demo)
    say(
      `A demo hub runs${code === 0 ? ' too' : ''}: ${addressOf(demo)} (mctl hub stop --demo)`
    );
  return code;
}

/** undefined: none runs, or it did not say so in time. Then nothing is said about it. */
async function askForDemo({ kind }: Copy): Promise<HubStatus | undefined> {
  const stateDir = hubStateDir(kind, process.env, true);
  const answer = await Promise.race([
    askHub(stateDir, 'status', { limitMs: DEMO_MS }).catch(() => undefined),
    // The limit alone is not enough: whoever does not prove to be a hub gets more time. In two steps,
    // because a timer that is over comes before an answer that arrived while this process stood still.
    pause(DEMO_MS)
      .then(() => pause(DEMO_MS / 2))
      .then(() => undefined),
  ]);
  return answer?.outcome === 'answered' && answer.status.demo
    ? answer.status
    : undefined;
}

async function describe(copy: Copy): Promise<number> {
  const { stateDir } = copy;
  const before = readHubRecord(stateDir);
  const answer = await askHub(stateDir, 'status');
  // `--demo` describes also a hub that is no demo, when that one answers.
  const isDescribed = isDemo && answer.outcome === 'answered';
  if (isOfOtherKind(stateDir, answer) && !isDescribed)
    return fail(otherKind(stateDir, answer));
  if (answer.outcome === 'nobody') {
    // Only a record that was there all the time: a hub that starts right now writes a new one,
    // and one that stops cleanly takes its own away.
    const after = readHubRecord(stateDir);
    return notRunning(
      stateDir,
      isSameRecord(before, after) ? after : undefined
    );
  }
  if (answer.outcome === 'foreign') return fail(foreignHub(stateDir, answer));
  if (answer.outcome === 'silent') return fail(silentHub(answer.reason));
  if (answer.outcome === 'unreachable') return fail(unreachableHub(stateDir));

  const hub = answer.status;
  const name = hub.demo ? 'The demo hub' : 'The hub';
  const phases = {
    running: `${name} runs.`,
    starting: `${name} is starting.`,
    stopping: `${name} is stopping.`,
  };
  say(
    (phases[hub.phase] ?? `${name} says: ${hub.phase}`) +
      (hub.demo ? ` ${MADE_UP}` : isDemo ? ' It is no demo.' : '')
  );
  say(`  Address:  ${addressOf(hub)}`);
  say(`  Version:  ${hub.version}, ${hub.kind}: ${hub.root}`);
  say(`  Since:    ${hub.since}`);
  say(`  Process:  ${hub.pid}`);
  say(
    `  Log:      ${hubLogFile(stateDir)}` +
      (hub.logFault ? ` (cannot be written: ${hub.logFault})` : '')
  );
  const code = hub.phase === 'running' ? 0 : 1;
  // What follows names commands, and with --demo they would leave this hub alone.
  if (isDemo && !hub.demo) return code;
  sayWhatWasWrong(hub, stateDir);
  if (hub.store?.newerBy) {
    say(
      `The store of this hub was changed by ${hub.store.newerBy}, which only added to it.\n` +
        `This hub uses the rest, and what was added stays for that version.`
    );
  }
  if (!isSameFolder(hub.root, copy.root)) {
    say(
      `This is not the hub of this mctl, which is ${nameOf(copy)}.\n` +
        `To change that: mctl hub stop, then mctl hub start`
    );
  }
  return code;
}

// ---------------------------------------------------------------------------
// open
// ---------------------------------------------------------------------------

/** `open` with its options, each at most once. undefined: this is no way to call it. */
function openWith([command, ...options]: string[]):
  | ((copy: Copy) => Promise<number>)
  | undefined {
  if (command !== 'open') return undefined;
  let at: string | undefined;
  let hasBrowser = true;
  for (const option of options) {
    if (option === '--no-browser' && hasBrowser) hasBrowser = false;
    else if (option.startsWith('--at=') && at === undefined)
      at = option.slice('--at='.length);
    else return undefined;
  }
  return (copy) => open(copy, at, hasBrowser);
}

/**
 * Leads a browser to the page of the hub, with a code that signs it in. Only a hub that has proven
 * itself is asked, and the port is the one of the same answer. The code is never printed.
 */
async function open(
  { stateDir }: Copy,
  at: string | undefined,
  hasBrowser: boolean
): Promise<number> {
  if (at !== undefined && !isAddressHere(at)) {
    return fail(
      `--at takes only an address of this machine: http://127.0.0.1:<port> or http://localhost:<port>.\n` +
        'Nothing was opened.'
    );
  }
  const first = await askHub(stateDir, 'status');
  if (isOfOtherKind(stateDir, first))
    return fail(`${otherKind(stateDir, first)} Nothing was opened.`);
  const answer =
    first.outcome === 'answered'
      ? await whenRunning(() => askHubForSecret(stateDir, 'code'))
      : first;
  if (answer.outcome !== 'answered')
    return fail(
      whyNoAnswer(stateDir, answer, {
        none: 'there is no dashboard to open',
        older: 'has no dashboard',
        nothing: 'Nothing was opened.',
      })
    );
  const { code, port } = answer.secret;
  const own = `http://127.0.0.1:${port}`;
  if (at === undefined && !(await hasPage(own)))
    return fail(olderHub('has no dashboard', 'Nothing was opened.'));

  const file = writeOpenFile(stateDir, at ?? own, code);
  if (!hasBrowser) {
    say(file);
    return 0;
  }
  const fault = await openInBrowser(file);
  const byHand = `Open this file in your browser within a minute:\n  ${file}`;
  if (fault !== undefined)
    return fail(`No browser could be opened (${fault}).\n${byHand}`);
  say(`OK The dashboard opens in your browser.\nNothing opened? ${byHand}`);
  return 0;
}

const olderHub = (lacks: string, nothing: string) =>
  `The hub that runs is older than this mctl, and ${lacks}. ${nothing}`.trimEnd() +
  '\n' +
  'Replace it: mctl hub stop, then mctl hub start';

/** Asks once more while the hub starts or stops, for a few seconds at most. */
async function whenRunning<
  Answer extends { outcome: string; reason?: unknown },
>(ask: () => Promise<Answer>): Promise<Answer> {
  const end = Date.now() + OPEN_MS;
  for (;;) {
    const answer = await ask();
    const isReady =
      answer.outcome !== 'refused' || answer.reason !== 'NOT_RUNNING';
    if (isReady || Date.now() >= end) return answer;
    await pause(50);
  }
}

/** Why a hub did not do what it was asked for. */
function whyNoAnswer(
  stateDir: string,
  answer: Exclude<HubDevicesAnswer, { outcome: 'answered' }>,
  /** `none`: what follows when no hub runs. `older`: what one from before does not have. */
  { none, older, nothing }: { none: string; older: string; nothing: string }
): string {
  switch (answer.outcome) {
    case 'nobody':
      return `No ${hubName()} runs, so ${none}. Start it with: mctl hub start`;
    case 'foreign':
      return `${foreignHub(stateDir, answer)}\n${nothing}`.trimEnd();
    case 'silent':
      return silentHub(answer.reason);
    case 'unreachable':
      return unreachableHub(stateDir);
    case 'refused':
      return answer.reason === 'NOT_RUNNING'
        ? `The hub is starting or stopping, and was not ready within ${OPEN_MS / 1000} seconds. ${nothing}`.trimEnd() +
            '\nLook with: mctl hub status'
        : olderHub(older, nothing);
  }
}

/** False for a hub from before it had a page: for that one, `/` is a path that nobody has. */
async function hasPage(address: string): Promise<boolean> {
  try {
    const { status } = await fetch(address, {
      method: 'HEAD',
      signal: AbortSignal.timeout(OPEN_MS),
    });
    return status !== 401;
  } catch {
    // It has just given a code, so it is there. The browser shows what is wrong now.
    return true;
  }
}

// ---------------------------------------------------------------------------
// devices
// ---------------------------------------------------------------------------

/** `devices`, or `devices remove` with one id or several. undefined: this is no way to call it. */
function devicesWith([command, action, ...ids]: string[]):
  | ((copy: Copy) => Promise<number>)
  | undefined {
  if (command !== 'devices') return undefined;
  if (action === undefined) return listDevices;
  const isRight =
    action === 'remove' &&
    ids.length > 0 &&
    !ids.some((id) => id.startsWith('-'));
  return isRight ? (copy) => removeDevices(copy, ids) : undefined;
}

/** The devices of the hub that this command is about. undefined: it has said why there are none. */
async function askForDevices({ stateDir }: Copy, nothing: string) {
  const first = await askHub(stateDir, 'status');
  if (isOfOtherKind(stateDir, first)) {
    fail(`${otherKind(stateDir, first)} ${nothing}`.trimEnd());
    return undefined;
  }
  const answer =
    first.outcome === 'answered'
      ? await whenRunning(() => askHubForDevices(stateDir))
      : first;
  if (answer.outcome === 'answered') return answer;
  fail(
    whyNoAnswer(stateDir, answer, {
      none: 'nobody can say who is signed in',
      older: 'cannot list or remove devices',
      nothing,
    })
  );
  return undefined;
}

async function listDevices(copy: Copy): Promise<number> {
  const answer = await askForDevices(copy, '');
  if (answer === undefined) return 1;
  const { status, devices, notWritten } = answer;
  say(`Signed in to the ${hubName()} at ${addressOf(status)}\n`);
  for (const line of tableOf(devices, new Date())) say(line);
  const same = sameIds(devices);
  if (same.length > 0) say(['', ...same].join('\n'));
  say(
    devices.some(({ removable }) => removable)
      ? '\nTo sign out one or more of them: mctl hub devices remove <id> [<id> ...]'
      : '\nNo browser is signed in. To sign one in: mctl hub open'
  );
  if (notWritten)
    say(
      `${notWritten.count} removal${notWritten.count === 1 ? ' is' : 's are'} not on the disk yet (${notWritten.fault}). ` +
        'The hub tries again every minute.'
    );
  sayDevicesFault(status, copy.stateDir);
  return 0;
}

const LOOK = 'Look with: mctl hub devices';

/** Looks all of them up first, so that a slip in one name leaves everybody signed in. */
async function removeDevices(copy: Copy, names: string[]): Promise<number> {
  const answer = await askForDevices(copy, 'Nothing was removed.');
  if (answer === undefined) return 1;
  const result = find(answer.devices, names);
  if ('wrong' in result)
    return fail([...result.wrong, `Nothing was removed. ${LOOK}`].join('\n'));
  const left = [...result.found];
  let code = 0;
  for (let device = left.shift(); device; device = left.shift()) {
    const all = removedWith(answer.devices, device.id);
    const outcome = await removeOne(copy, all);
    if (outcome !== 'removed') code = 1;
    if (outcome === 'no-answer' && left.length > 0)
      return fail(`Not tried: ${left.map(shortId).join(', ')}`);
  }
  return code;
}

/**
 * Takes out one id, with the devices that have it. `no-answer`: the hub is not there any more, or
 * cannot do this, so the next one needs no try.
 */
async function removeOne(
  { stateDir }: Copy,
  devices: HubDevice[]
): Promise<'removed' | 'not-for-sure' | 'no-answer'> {
  const [device] = devices;
  const id = shortId(device);
  const answer = await removeHubDevice(stateDir, device.id);
  if (answer.outcome === 'removed') {
    if (answer.fault === null) {
      say(`OK ${id} ${wasSignedOut(devices)}${pagesWere(answer.streams)}`);
      return 'removed';
    }
    fail(
      `${id} is signed out now, but the list of devices could not be written (${answer.fault}).\n` +
        `If the hub ends before that works, this device is known again. The hub tries again every minute.\n${LOOK}`
    );
    return 'not-for-sure';
  }
  if (answer.outcome === 'refused' && answer.reason === 'NO_SUCH_DEVICE') {
    fail(
      `${id} is not signed in any more. Another command was faster, or the first answer of the hub was lost.\n${LOOK}`
    );
    return 'not-for-sure';
  }
  if (answer.outcome === 'refused') {
    const { reason } = answer;
    if (reason === 'NOT_RUNNING') {
      fail(
        `The hub is starting or stopping, so ${id} was not removed.\n${LOOK}`
      );
      return 'no-answer';
    }
    if (reason === 'UNKNOWN_COMMAND') {
      fail(olderHub('cannot remove devices', `${id} was not removed.`));
      return 'no-answer';
    }
    fail(
      (reason === 'IS_THE_COMMAND_LINE'
        ? `The hub says that ${id} is the command line itself, so it was not removed.`
        : // A newer hub can have a reason that this version does not know.
          `The hub refused to remove ${id} (${String(reason)}).`) + `\n${LOOK}`
    );
    return 'not-for-sure';
  }
  fail(
    `The hub did not answer, so it is not known whether ${id} was removed.\n${LOOK}`
  );
  return 'no-answer';
}

// ---------------------------------------------------------------------------
// hooks
// ---------------------------------------------------------------------------

/** `hooks try`. undefined: this is no way to call it. */
function hooksWith([command, action, ...more]: string[]):
  | ((copy: Copy) => Promise<number>)
  | undefined {
  return command === 'hooks' && action === 'try' && more.length === 0
    ? tryHooks
    : undefined;
}

/** `hooks install`, `remove` and `status`. They ask no hub, so it does not matter which one has the place, and no message has a path. */
async function hookSettings(asked: Asked, isForDemo: boolean) {
  if (isForDemo) return fail(`${NO_HOOKS_IN_DEMO} Nothing was changed.`);
  const root = findRoot();
  if (root === null) return fail(NO_ROOT);
  try {
    const machine = thisMachine(describeInstallation(root));
    return await runHookSettings(asked, machine, USAGE);
  } catch (err) {
    const { code } = err as NodeJS.ErrnoException;
    return fail(
      `'mctl hub hooks ${asked.action}' failed${code ? ` (${code})` : ''}. Look with: mctl hub hooks status`
    );
  }
}

/**
 * The program says nothing, whatever happens, because an agent runs it. So whether an event arrived is asked of the
 * hub, which counts the trials.
 */
async function tryHooks(copy: Copy): Promise<number> {
  if (isDemo) return fail(`${NO_HOOKS_IN_DEMO} Nothing was started.`);
  const { stateDir } = copy;
  const first = await whenRunning(async () => {
    const answer = await askHub(stateDir, 'status');
    return answer.outcome === 'answered' && answer.status.phase !== 'running'
      ? ({ outcome: 'refused', reason: 'NOT_RUNNING' } as const)
      : answer;
  });
  const words = {
    none: 'no event of a hook gets anywhere',
    older: 'takes no events of hooks',
    nothing: 'Nothing was started.',
  };
  if (first.outcome === 'refused')
    return fail(whyNoAnswer(stateDir, first, words));
  if (isOfOtherKind(stateDir, first))
    return fail(`${otherKind(stateDir, first)} ${words.nothing}`);
  const isNobody = first.outcome === 'nobody';
  const before =
    first.outcome === 'answered' ? first.status.hookTrials : undefined;
  if (first.outcome === 'answered' && before === undefined)
    return fail(olderHub(words.older, words.nothing));
  if (first.outcome !== 'answered' && !isNobody)
    return fail(whyNoAnswer(stateDir, first, words));

  const trials = await tryProgram(copy);
  if (trials === undefined)
    return fail(
      'This copy of m-control does not have the program for hooks. Run the installer again.'
    );
  const times = timesOf(trials);
  const fault = trials.find((trial) => trial.fault !== null)?.fault;
  const why = fault
    ? `\nOne time something was wrong with the program: ${fault}.`
    : '';
  if (isNobody)
    return fail(`${whyNoAnswer(stateDir, first, words)}\n${times}${why}`);
  const last = await askHub(stateDir, 'status');
  const after = last.outcome === 'answered' ? (last.status.hookTrials ?? 0) : 0;
  const taken = Math.max(0, Math.min(trials.length, after - (before ?? 0)));
  const result = `The hub took the event${taken < trials.length ? ' only' : ','} ${taken} times of ${trials.length}.`;
  if (taken < trials.length || fault)
    return fail(
      `${result}${why}\n${times}\nLook with: mctl hub status. Then try again.`
    );
  say(`OK ${result}\n${times}`);
  return 0;
}
