#!/usr/bin/env node
/**
 * hello-world — Tool Protocol v1 reference implementation.
 *
 * stdin  <- JSON ToolRequest
 * stdout -> NDJSON ToolEvent stream
 * stderr -> raw diagnostic logs (if any)
 * exit      0 = success, 1 = expected failure (after error event), >=2 = crash
 *
 * This is intentionally plain JS (no TypeScript, no build step).
 * Tools are standalone processes — they should have minimal dependencies.
 */

'use strict';

// ---------------------------------------------------------------------------
// Protocol helpers
// ---------------------------------------------------------------------------

function emit(type, payload) {
  const event = {
    type,
    ts: new Date().toISOString(),
    toolId: 'hello-world',
    payload,
  };
  process.stdout.write(JSON.stringify(event) + '\n');
}

const started = (meta = {}) => emit('started', { meta });
const log = (level, message, data) =>
  emit('log', { level, message, ...(data !== undefined ? { data } : {}) });
const result = (payload) => emit('result', payload);
const error = (message, code, recoverable = true) =>
  emit('error', { message, code, recoverable });

// ---------------------------------------------------------------------------
// Read stdin to EOF and parse ToolRequest
// ---------------------------------------------------------------------------

async function readRequest() {
  return new Promise((resolve, reject) => {
    const chunks = [];
    process.stdin.on('data', (chunk) => chunks.push(chunk));
    process.stdin.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolve(JSON.parse(raw));
      } catch (err) {
        // Not err.message: it quotes the text around the error, and the request
        // holds the config, tokens included. The position is safe to show.
        const [position] = / \(line \d+ column \d+\)$/.exec(err.message) ?? [
          '',
        ];
        reject(
          new Error(
            `Failed to parse ToolRequest from stdin: not valid JSON${position}`
          )
        );
      }
    });
    process.stdin.on('error', reject);
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

/** Returns the exit code. */
async function main() {
  started();

  let request;
  try {
    request = await readRequest();
  } catch (err) {
    error(err.message, 'INVALID_REQUEST', false);
    return 1;
  }

  const { context, input } = request;

  log('info', `Running in workspace: ${context.workspaceRoot}`);

  // Simulate doing actual work
  const name = input && input.name ? String(input.name) : 'World';
  log('info', `Hello, ${name}!`);

  // Demonstrate data in log payload
  log('debug', 'Tool context received', {
    toolId: context.toolId,
    configKeys: Object.keys(context.config ?? {}),
  });

  result({
    message: `Hello, ${name}!`,
    toolId: context.toolId,
  });

  return 0;
}

// Never process.exit(): it drops the events that mctl has not read yet. With
// process.exitCode, Node.js ends by itself once they are out.
main().then(
  (code) => {
    process.exitCode = code;
  },
  (err) => {
    error(`Unhandled error: ${err.message}`, 'UNHANDLED_ERROR', false);
    process.exitCode = 2;
  }
);
