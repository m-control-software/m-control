/**
 * Setup file of the Vitest project `unit`: starting a process or opening a port
 * throws. It keeps the slow tests in `integration`, without anyone having to check.
 * The convention is in docs/ai/CODING-GUIDELINES.md -> "Tests".
 */
import childProcess from 'child_process';
import dgram from 'dgram';
import { syncBuiltinESMExports } from 'module';
import net from 'net';
import { afterAll } from 'vitest';

let first: Error | undefined;

function forbid(target: object, name: string, action: string): void {
  Object.assign(target, {
    [name]: () => {
      const error = new Error(
        `A unit test must not ${action}, and this one called ${name}(). ` +
          `Rename the file to *.int.test.ts: then it runs in the project ` +
          `'integration', where this is allowed.`
      );
      first ??= error;
      throw error;
    },
  });
}

for (const name of [
  'spawn',
  'spawnSync',
  'exec',
  'execSync',
  'execFile',
  'execFileSync',
  'fork',
]) {
  forbid(childProcess, name, 'start a process');
}
// Every server of net, http, https and tls listens through this one.
forbid(net.Server.prototype, 'listen', 'open a port');
forbid(dgram.Socket.prototype, 'bind', 'open a port');

// For `import { spawn } from 'child_process'`, also in the code under test.
syncBuiltinESMExports();

// The code under test may catch the error and go on. Then the test passes without
// what it is about, or fails with a message that does not show the cause.
afterAll(() => {
  if (first) throw first;
});
