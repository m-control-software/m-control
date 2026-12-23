import { StringDecoder } from 'string_decoder';
import { RunnerDiagnostic, RunnerOptions } from '../types';

/**
 * Where one run reports what is not a ToolEvent: the runner's own warnings and
 * the tool's stderr. No method throws because of the consumer's callback, so
 * they are safe to call from process and stream listeners, also after the run
 * has ended.
 */
export interface DiagnosticsOutput {
  /** A warning from the runner itself, without prefix or line break. */
  warn(message: string): void;
  /** One chunk of the tool's stderr, exactly as it arrived. */
  toolStderr(chunk: Buffer): void;
  /** The tool's stderr has ended; delivers what a split character held back. */
  toolStderrEnd(): void;
}

/**
 * Without `onDiagnostic` everything goes to process.stderr: warnings as
 * `[runner:<id>]` lines, tool stderr as the same bytes. With it, everything
 * goes to the callback and nothing to process.stderr.
 *
 * `onCallbackError` is called the first time the callback throws or rejects.
 */
export function createDiagnosticsOutput(
  toolId: string,
  onDiagnostic: RunnerOptions['onDiagnostic'],
  onCallbackError: (err: unknown) => void
): DiagnosticsOutput {
  if (!onDiagnostic) {
    return {
      warn: (message) => {
        process.stderr.write(`[runner:${toolId}] ${message}\n`);
      },
      toolStderr: (chunk) => {
        process.stderr.write(chunk);
      },
      toolStderrEnd: () => {},
    };
  }

  let failed = false;
  const fail = (err: unknown): void => {
    if (failed) return;
    failed = true;
    onCallbackError(err);
  };
  const deliver = (diagnostic: RunnerDiagnostic): void => {
    try {
      // An async function is assignable to a void callback, and its unhandled
      // rejection would end the whole process, not just this run.
      const returned: unknown = onDiagnostic(diagnostic);
      if (returned instanceof Promise) returned.catch(fail);
    } catch (err) {
      fail(err);
    }
  };

  const decoder = new StringDecoder('utf-8');
  const deliverText = (text: string): void => {
    if (text) deliver({ kind: 'tool-stderr', toolId, text });
  };

  return {
    warn: (message) =>
      deliver({ kind: 'runner', toolId, level: 'warn', message }),
    toolStderr: (chunk) => deliverText(decoder.write(chunk)),
    toolStderrEnd: () => deliverText(decoder.end()),
  };
}
