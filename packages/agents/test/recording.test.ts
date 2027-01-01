import { describe, expect, it } from 'vitest';
import { EIGHT } from './readings';
import { Played, Recording } from './recording';

const terminal = new Recording('claude-code-sessions-windows-terminal');

describe('a recording', () => {
  it('has the file of line 9 at its time, and nothing before it', () => {
    expect(terminal.at(13_219)).toEqual({ folder: {}, running: {} });
    const { folder, running } = terminal.at(13_220);
    expect(folder).toEqual({
      '1001.json': {
        pid: 1001,
        sessionId: 'S1-recorded',
        cwd: 'D:\\work\\play',
        version: '2.1.358',
        kind: 'interactive',
        entrypoint: 'cli',
        startedAt: EIGHT + 13_216,
        procStart: expect.stringMatching(/^134\d{15}$/),
      },
    });
    expect(running[1001]).toBe(
      (folder['1001.json'] as { procStart: string }).procStart
    );
  });

  it('has the file of line 11 after it, and the process of line 14', () => {
    const { folder, running } = terminal.at(13_232);
    expect(folder['1001.json']).toMatchObject({
      status: 'idle',
      statusUpdatedAt: EIGHT + 13_150,
    });
    // 11.2 s after eight o'clock.
    expect(BigInt(running[1001]) / 10_000n - 11_644_473_600_000n).toBe(
      BigInt(EIGHT + 11_251)
    );
  });

  it('has a file that went before its process, and one that stayed', () => {
    expect(terminal.at(359_557)).toMatchObject({
      folder: {},
      running: { 1001: expect.any(String) },
    });
    expect(terminal.at(360_128).running).toEqual({});
    expect(Object.keys(terminal.at(428_976).folder)).toEqual(['1004.json']);
    expect(terminal.at(428_976).running).toEqual({});
  });

  it('has the situations, and of one that was done again the last try', () => {
    expect(terminal.situations).toHaveLength(19);
    const apps = new Recording('claude-code-sessions-windows-apps');
    expect(apps.situations).toEqual([
      { name: 'desktop-app', from: 323_231, to: 443_186 },
      { name: 'vscode', from: 471_335, to: 556_186 },
    ]);
  });

  it('is played by the clock of a test', async () => {
    const played = new Played(terminal, 300);
    expect(played.time).toBe(300);
    expect(played.clock.wall()).toBe(EIGHT + 300);
    expect(await played.names()).toEqual([]);
    await played.clock.pass(13_000);
    expect(await played.names()).toEqual(['1001.json']);
    expect(played.isThere(1001)).toBe(true);
  });
});
