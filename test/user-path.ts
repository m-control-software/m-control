import { spawnSync } from 'child_process';
import { randomUUID } from 'crypto';
import { expect } from 'vitest';

/**
 * A stand-in for the registry key that holds the user's PATH, below
 * HKEY_CURRENT_USER. No test reads or writes the real one. Remove it after the test.
 */
export class PathKey {
  readonly name = `Software\\m-control-test-${randomUUID()}`;

  private reg(...args: string[]) {
    const [command, ...rest] = args;
    return spawnSync('reg', [command, `HKCU\\${this.name}`, ...rest], {
      encoding: 'utf8',
    });
  }

  set(type: 'REG_SZ' | 'REG_EXPAND_SZ', value: string): void {
    const r = this.reg('add', '/v', 'Path', '/t', type, '/d', value, '/f');
    expect(r.status, r.stderr).toBe(0);
  }

  /** Type and text as they are stored, or undefined without a PATH. */
  get(): { type: string; value: string } | undefined {
    const { stdout } = this.reg('query', '/v', 'Path');
    const [, type, value] =
      /^ +Path +(REG_\w+) +(.*?)\r?$/im.exec(stdout) ?? [];
    return type === undefined ? undefined : { type, value };
  }

  remove(): void {
    this.reg('delete', '/f');
  }
}
