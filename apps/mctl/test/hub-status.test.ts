import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askHub, hubRecordFile, hubStopFile } from '@m-control/core';
import { runHub } from '../src/commands/hub';
import { openFileOf } from '../src/commands/hub-open';
import { findRoot } from '../src/installation';

/**
 * `mctl hub status` when no hub answers. A hub can start or end while it is asked, and here
 * that happens at exactly that moment. Real hubs: test/hub-*.int.test.ts.
 */

vi.mock('@m-control/core', async (original) => ({
  ...(await original<typeof import('@m-control/core')>()),
  askHub: vi.fn(),
}));

vi.mock('../src/installation', async (original) => {
  const real = await original<typeof import('../src/installation')>();
  return { ...real, findRoot: vi.fn(real.findRoot) };
});

let state: string;
let output: string;

beforeEach(() => {
  state = fs.mkdtempSync(path.join(os.tmpdir(), 'hub status-'));
  vi.stubEnv('M_CONTROL_STATE_DIR', state);
  output = '';
  vi.spyOn(console, 'log').mockImplementation((text: string) => {
    output += `${text}\n`;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(state, { recursive: true, force: true, maxRetries: 5 });
});

const write = (pid: number) =>
  fs.writeFileSync(
    hubRecordFile(state),
    JSON.stringify({ pid, version: '1', root: 'x', since: `${pid}` })
  );
const remove = () => fs.rmSync(hubRecordFile(state));

/** Runs it while nobody answers, and does `meanwhile` at the moment of the question. */
async function status(meanwhile: () => void): Promise<string> {
  vi.mocked(askHub).mockImplementation(async () => {
    meanwhile();
    return { outcome: 'nobody' };
  });
  expect(await runHub(['status'])).toBe(1);
  expect(output).toContain('No hub runs');
  return output;
}

describe('the hub before', () => {
  const UNCLEAN = 'did not stop cleanly';

  it('did not stop cleanly when its record is still there', async () => {
    write(1);
    expect(await status(() => undefined)).toContain(UNCLEAN);
  });

  it('is not a hub that begins to start right now', async () => {
    expect(await status(() => write(2))).not.toContain(UNCLEAN);
  });

  it('is not a hub that takes over from one that crashed', async () => {
    write(1);
    expect(await status(() => write(2))).not.toContain(UNCLEAN);
  });

  it('is not a hub that stops cleanly right now', async () => {
    write(1);
    expect(await status(remove)).not.toContain(UNCLEAN);
  });
});

describe('stop', () => {
  // Or whatever looks after the hub would start one that the user has just stopped.
  it('writes down that nobody wants a hub, also when the last one had crashed', async () => {
    write(1);
    expect(await status(() => undefined)).not.toContain('told to stop');
    expect(await runHub(['stop'])).toBe(0);
    output = '';
    const after = await status(() => undefined);
    expect(after).toContain('did not stop cleanly');
    expect(after).toContain('It was told to stop');
  });

  it('leaves no record where there was none', async () => {
    vi.mocked(askHub).mockResolvedValue({ outcome: 'nobody' });
    expect(await runHub(['stop'])).toBe(0);
    expect(fs.existsSync(hubRecordFile(state))).toBe(false);
  });

  // A start can be waiting then, and nothing else would tell of this stop.
  it('writes down when it was, also where no hub and no record is', async () => {
    vi.mocked(askHub).mockResolvedValue({ outcome: 'nobody' });
    expect(fs.existsSync(hubStopFile(state))).toBe(false);
    await runHub(['stop']);
    const first = fs.readFileSync(hubStopFile(state), 'utf8');
    await new Promise((resolve) => setTimeout(resolve, 5));
    await runHub(['stop']);
    expect(fs.readFileSync(hubStopFile(state), 'utf8') > first).toBe(true);
  });

  it('makes no state folder for that', async () => {
    vi.mocked(askHub).mockResolvedValue({ outcome: 'nobody' });
    const nowhere = path.join(state, 'nowhere');
    vi.stubEnv('M_CONTROL_STATE_DIR', nowhere);
    expect(await runHub(['stop'])).toBe(0);
    expect(fs.existsSync(nowhere)).toBe(false);
  });

  it.each([
    { outcome: 'nobody' },
    { outcome: 'foreign', orHub: null },
  ] as const)(
    'deletes the file that led a browser to the hub of this command: %j',
    async (answer) => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.mocked(askHub).mockResolvedValue(answer);
      fs.writeFileSync(openFileOf(state), 'x');
      await runHub(['stop']);
      expect(fs.existsSync(openFileOf(state))).toBe(false);
    }
  );
});

describe('start', () => {
  let errors: string;
  beforeEach(() => {
    errors = '';
    vi.spyOn(console, 'error').mockImplementation((t) => (errors += `${t}\n`));
    // A copy with a hub that is never started here.
    const root = path.join(state, 'copy');
    const bundle = path.join(root, 'apps/hub/dist/bundle');
    fs.mkdirSync(bundle, { recursive: true });
    fs.writeFileSync(path.join(bundle, 'index.js'), '');
    fs.writeFileSync(path.join(root, 'package.json'), '{"version":"1.0.0"}');
    vi.mocked(findRoot).mockReturnValue(root);
    fs.writeFileSync(openFileOf(state), 'with a code');
  });
  // The real one again.
  afterEach(() => void vi.mocked(findRoot).mockReset());
  const isThere = () => fs.existsSync(openFileOf(state));

  it.each([
    [{ outcome: 'silent', reason: 'no answer' }, 'does not answer'],
    [{ outcome: 'unreachable' }, 'cannot be reached'],
    [{ outcome: 'foreign', orHub: null }, 'Another program has taken'],
  ] as const)(
    'leaves no file with a code behind when it starts nothing: %j',
    async (answer, is) => {
      vi.mocked(askHub).mockReset().mockResolvedValue(answer);
      expect(await runHub(['start'])).toBe(1);
      expect(errors).toContain(is);
      expect(isThere()).toBe(false);
      // Asking a hub that hangs takes seconds, so once has to do.
      expect(askHub).toHaveBeenCalledTimes(1);
    }
  );

  it('leaves none behind either when the hub could not write its log', async () => {
    vi.mocked(askHub).mockResolvedValue({ outcome: 'nobody' });
    fs.writeFileSync(path.join(state, 'logs'), 'no folder');
    expect(await runHub(['start'])).toBe(1);
    expect(errors).toContain('The hub cannot write there');
    expect(isThere()).toBe(false);
  });

  it('changes nothing for a demo that has lost its mark, whatever it does', async () => {
    for (const phase of ['stopping', 'running']) {
      const status = { port: 5, phase, pid: 1, demo: true };
      vi.mocked(askHub).mockResolvedValueOnce({
        outcome: 'answered',
        status,
      } as never);
    }
    expect(await runHub(['start'])).toBe(1);
    expect(errors).toContain('belongs to a demo hub');
    expect(fs.readFileSync(openFileOf(state), 'utf-8')).toBe('with a code');
  });
});

describe('with --demo, a hub that is no demo', () => {
  let errors: string;
  beforeEach(() => {
    errors = '';
    vi.spyOn(console, 'error').mockImplementation((t) => (errors += `${t}\n`));
    fs.mkdirSync(path.join(state, 'demo'));
    fs.writeFileSync(path.join(state, 'demo', 'devices.json'), '{}');
    fs.writeFileSync(openFileOf(path.join(state, 'demo')), 'of that hub');
  });
  const isUntouched = () =>
    fs.readFileSync(openFileOf(path.join(state, 'demo')), 'utf-8') ===
    'of that hub';

  it.each([
    [{ outcome: 'silent', reason: 'no answer' }, 'does not answer (no answer)'],
    [{ outcome: 'unreachable' }, 'cannot be reached'],
    [{ outcome: 'foreign', orHub: { is: 'hanging' } }, 'could not prove'],
    [{ outcome: 'foreign', orHub: { is: 'older', pid: 5 } }, 'could not prove'],
    [{ outcome: 'nobody' }, 'No hub runs there'],
  ] as const)(
    'gets no command that leaves it alone: %j',
    async (answer, is) => {
      vi.mocked(askHub).mockResolvedValue(answer);
      expect(await runHub(['status', '--demo'])).toBe(1);
      expect(output).toBe('');
      expect(errors).toContain('has the state of a hub that is no demo.');
      expect(errors).toContain(is);
      expect(errors).toContain('Correct M_CONTROL_STATE_DIR');
      expect(errors).not.toContain('mctl hub');
      if (answer.outcome === 'nobody') {
        expect(await runHub(['stop', '--demo'])).toBe(0);
        expect(isUntouched()).toBe(true);
        return;
      }
      // The other commands say the same, and do nothing.
      vi.mocked(askHub).mockClear();
      for (const command of ['stop', 'open', 'devices']) {
        errors = '';
        expect(await runHub([command, '--demo'])).toBe(1);
        expect(errors, command).toContain(is);
        expect(errors, command).not.toContain('mctl hub');
      }
      expect(vi.mocked(askHub).mock.calls.map(([, what]) => what)).toEqual(
        Array(3).fill('status')
      );
      expect(isUntouched()).toBe(true);
    }
  );

  it('has a counterpart: a demo that has lost its mark is left alone without --demo', async () => {
    const status = { port: 5, phase: 'running', pid: 1, demo: true };
    const answer = { outcome: 'answered', status } as never;
    vi.mocked(askHub).mockReset().mockResolvedValue(answer);
    fs.writeFileSync(openFileOf(state), 'of the demo');
    for (const command of ['stop', 'status', 'devices', 'open']) {
      errors = '';
      expect(await runHub([command])).toBe(1);
      expect(errors, command).toContain('belongs to a demo hub');
      expect(fs.readFileSync(openFileOf(state), 'utf-8')).toBe('of the demo');
    }
    const asked = vi.mocked(askHub).mock.calls.map(([, what]) => what);
    expect(new Set(asked)).toEqual(new Set(['status']));
  });

  it('is described when it answers, and also without such a command', async () => {
    const status = {
      ...{ port: 5, phase: 'running', pid: 1, root: 'elsewhere' },
      devicesFault: 'EACCES',
    };
    vi.mocked(askHub).mockResolvedValue({
      outcome: 'answered',
      status,
    } as never);
    expect(await runHub(['status', '--demo'])).toBe(0);
    expect(output).toContain('The hub runs. It is no demo.');
    expect(output).toContain('http://127.0.0.1:5');
    expect(output + errors).not.toContain('mctl hub');
  });
});

describe('a hub that could not use the config', () => {
  const says = async (more: object) => {
    const status = { port: 5, phase: 'running', pid: 1, root: 'x', ...more };
    const answer = { outcome: 'answered', status } as never;
    vi.mocked(askHub).mockReset().mockResolvedValue(answer);
    output = '';
    expect(await runHub(['status'])).toBe(0);
    return output;
  };

  it('is told with what it means and what helps', async () => {
    const text = await says({ configNotUsed: true });
    expect(text).toContain('config was not used');
    expect(text).toContain('one config folder');
    expect(text).toContain('mctl doctor');
  });

  it.each([{}, { configNotUsed: false }])(
    'is not one that says %j',
    async (more) => {
      expect(await says(more)).not.toContain('config');
    }
  );
});

describe('a hub whose CLAUDE_CONFIG_DIR is no profile', () => {
  const says = async (more: object) => {
    const status = { port: 5, phase: 'running', pid: 1, root: 'x', ...more };
    const answer = { outcome: 'answered', status } as never;
    vi.mocked(askHub).mockReset().mockResolvedValue(answer);
    output = '';
    expect(await runHub(['status'])).toBe(0);
    return output;
  };

  it('is told with what it means and what helps', async () => {
    const text = await says({ claudeFolderNotRead: true });
    expect(text).toContain('CLAUDE_CONFIG_DIR');
    expect(text).toContain('are not shown');
    expect(text).toContain('"dir"');
  });

  it.each([{}, { claudeFolderNotRead: false }])(
    'is not one that says %j',
    async (more) => {
      expect(await says(more)).not.toContain('CLAUDE_CONFIG_DIR');
    }
  );
});

describe('without --demo, the folder of a demo', () => {
  it.each([
    [['status']],
    [['stop']],
    [['open', '--no-browser']],
    [['devices']],
    [['devices', 'remove', '3f9a']],
  ])('is refused by %j, and nobody is asked', async (args) => {
    let errors = '';
    vi.spyOn(console, 'error').mockImplementation((t) => (errors += `${t}\n`));
    vi.mocked(askHub).mockClear();
    fs.writeFileSync(path.join(state, 'demo.txt'), '');
    expect(await runHub(args)).toBe(1);
    expect(errors).toContain(`${state} belongs to a demo hub`);
    expect(errors).toContain('--demo');
    expect(output).toBe('');
    expect(askHub).not.toHaveBeenCalled();
    expect(fs.readdirSync(state)).toEqual(['demo.txt']);
  });

  it('is left alone without a word when the version is switched', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(askHub)
      .mockReset()
      .mockResolvedValue({ outcome: 'silent', reason: 'no answer' });
    fs.writeFileSync(path.join(state, 'demo.txt'), '');
    for (const command of ['start', 'stop'])
      expect(await runHub([command, '--after-switch'])).toBe(0);
    expect(askHub).not.toHaveBeenCalled();
    expect(output).toBe('');
    expect(said).not.toHaveBeenCalled();
  });
});

describe('a demo hub next to it', () => {
  const isDemo = (folder: string) => path.basename(folder) === 'demo';

  it('is no reason to fail when it cannot be asked', async () => {
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (isDemo(folder)) throw new Error('EACCES');
      return { outcome: 'nobody' };
    });
    expect(await runHub(['status'])).toBe(1);
    expect(output).toBe('No hub runs.\nStart it with: mctl hub start\n');
  });

  it('is heard also when this process stood still for longer than its limit', async () => {
    const status = { demo: true, port: 5, phase: 'running', pid: 1 };
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (!isDemo(folder)) return { outcome: 'nobody' };
      // The answer is there, and nobody could read it: it comes with the next turn of the loop.
      const wait = new Int32Array(new SharedArrayBuffer(4));
      setTimeout(() => Atomics.wait(wait, 0, 0, 700), 1);
      await new Promise((resolve) => setTimeout(resolve, 600));
      return { outcome: 'answered', status } as never;
    });
    await runHub(['status']);
    expect(output).toContain(
      'A demo hub runs: http://127.0.0.1:5 (mctl hub stop --demo)'
    );
  });

  it('does not hide what keeps the real one from being asked', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(askHub).mockImplementation(async (folder) => {
      if (!isDemo(folder)) throw new Error('EACCES: the folder');
      await new Promise((resolve) => setTimeout(resolve, 50));
      return { outcome: 'nobody' };
    });
    expect(await runHub(['status'])).toBe(1);
    expect(String(errors.mock.calls[0][0])).toContain(
      "'mctl hub status' failed: EACCES: the folder"
    );
  });
});
