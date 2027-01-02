import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { endProcess } from '../src/adapters/ending';

/**
 * How the hub ends itself. That `process.exit` waits for a file which hangs, and that a real hub ends all the
 * same, is in test/hub-sessions.int.test.ts.
 */

let open: string[];
let ended: unknown[];
beforeEach(() => {
  vi.useFakeTimers();
  open = ['PipeWrap', 'Timeout'];
  ended = [];
  vi.spyOn(process, 'getActiveResourcesInfo').mockImplementation(() => open);
  // The real one does not come back.
  vi.spyOn(process, 'exit').mockImplementation((code) => {
    ended.push(code);
    throw new Error('ended');
  });
  vi.spyOn(process, 'kill').mockImplementation((_pid, signal) => {
    ended.push(signal);
    return true;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the end of the hub', () => {
  it('has its exit code at once when no file is open', () => {
    expect(() => endProcess(3)).toThrow('ended');
    expect(ended).toEqual([3]);
  });

  it('has it a moment later when a read is on its way', () => {
    open = ['FSReqPromise'];
    endProcess(0);
    vi.advanceTimersByTime(100);
    expect(ended).toEqual([]);
    open = [];
    expect(() => vi.advanceTimersByTime(10)).toThrow('ended');
    expect(ended).toEqual([0]);
  });

  it.each(['FSReqPromise', 'FSReqCallback'])(
    'comes by force after half a second when one hangs: %s',
    (what) => {
      open = [what];
      endProcess(0);
      vi.advanceTimersByTime(499);
      expect(ended).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(ended).toEqual(['SIGKILL']);
    }
  );

  it('comes by force at once when there is no time left', () => {
    open = ['FSReqPromise'];
    endProcess(1, 0);
    expect(ended).toEqual(['SIGKILL']);
  });
});
