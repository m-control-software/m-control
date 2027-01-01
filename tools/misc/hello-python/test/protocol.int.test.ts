import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  expectProtocol,
  runTool,
  runtimeAvailable,
} from '@m-control/test-support';

/** hello-python is the python protocol reference: it must stay conformant. */

const TOOL_DIR = path.resolve(__dirname, '..');

describe.skipIf(!runtimeAvailable(TOOL_DIR))('hello-python', () => {
  it('greets the name from input', () => {
    const r = runTool(TOOL_DIR, { input: { name: 'CI' } });
    expectProtocol(r, 'hello-python');
    expect(r.result?.message).toBe('Hello, CI!');
  });

  it('defaults to World', () => {
    const r = runTool(TOOL_DIR);
    expectProtocol(r, 'hello-python');
    expect(r.result?.message).toBe('Hello, World!');
  });

  // Python on a Polish Windows takes a pipe for this code page. It has no byte
  // 0x81, which is half of the last letter in UTF-8.
  it('reads the request as UTF-8, whatever the code page is', () => {
    const r = runTool(TOOL_DIR, {
      input: { name: 'MICHA\u0141' },
      env: { ...process.env, PYTHONIOENCODING: 'cp1250' },
    });
    expectProtocol(r, 'hello-python');
    expect(r.result?.message).toBe('Hello, MICHA\u0141!');
  });
});
