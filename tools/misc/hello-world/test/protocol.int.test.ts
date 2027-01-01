import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  expectProtocol,
  runTool,
  runToolWithSlowReader,
} from '@m-control/test-support';

/** hello-world is the node protocol reference: it must stay conformant. */

const TOOL_DIR = path.resolve(__dirname, '..');

describe('hello-world', () => {
  it('greets the name from input', () => {
    const r = runTool(TOOL_DIR, { input: { name: 'CI' } });
    expectProtocol(r, 'hello-world');
    expect(r.result?.message).toBe('Hello, CI!');
  });

  it('defaults to World', () => {
    const r = runTool(TOOL_DIR);
    expectProtocol(r, 'hello-world');
    expect(r.result?.message).toBe('Hello, World!');
  });

  it('loses nothing of a large result when the reader is slow', async () => {
    const name = 'x'.repeat(1_000_000);
    const r = await runToolWithSlowReader(TOOL_DIR, { input: { name } });
    expectProtocol(r, 'hello-world');
    expect(r.result?.message).toBe(`Hello, ${name}!`);
  });

  it('loses nothing before an error when the reader is slow', async () => {
    const r = await runToolWithSlowReader(TOOL_DIR, {
      workspaceRoot: 'x'.repeat(1_000_000),
      input: { name: { toString: 'cannot be called' } },
    });
    expectProtocol(r, 'hello-world');
    expect(r.error?.code).toBe('UNHANDLED_ERROR');
    expect(r.status).toBe(2);
  });
});
