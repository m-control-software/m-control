import * as path from 'path';
import { pathToFileURL } from 'url';
import { describe, expect, it } from 'vitest';

/** Which steps `pnpm verify` runs for its arguments, and what it says at the end. */

interface Step {
  name: string;
  run: string[];
}
interface Plan {
  run: Step[];
  leftOut: string[];
}

describe('scripts/verify-steps.mjs', async () => {
  const { plan, steps, summary } = (await import(
    pathToFileURL(path.resolve(__dirname, '../scripts/verify-steps.mjs')).href
  )) as {
    plan: (argv: string[]) => Plan;
    steps: Step[];
    summary: (seconds: string, leftOut: string[], skipped: string[]) => string;
  };

  const ALL = steps.map((step) => step.name);
  const names = (...argv: string[]) => plan(argv).run.map((step) => step.name);

  describe('plan', () => {
    it('has every step, unchanged, without arguments', () => {
      expect(plan([])).toEqual({ run: steps, leftOut: [] });
      expect(new Set(ALL).size).toBe(ALL.length);
    });

    // Nothing else notices when a check of what is public is taken out.
    it('looks for what must not be public, in files and in commits', () => {
      expect(steps).toContainEqual({ name: 'leaks', run: ['pnpm', 'leaks'] });
      expect(steps).toContainEqual({
        name: 'commits',
        run: ['pnpm', 'commits'],
      });
    });

    it('starts at --from', () => {
      expect(names('--from=build')).toEqual([
        'build',
        'look',
        'smoke',
        'smoke-page',
        'e2e',
        'smoke-kiosk',
        'smoke-front',
        'smoke-install',
      ]);
    });

    it('looks at the page only after it was built', () => {
      expect(ALL.indexOf('look')).toBeGreaterThan(ALL.indexOf('build'));
    });

    it('has only the steps of --only, in CI order', () => {
      expect(names('--only=lint')).toEqual(['lint']);
      expect(names('--only=lint', '--only=install')).toEqual([
        'install',
        'lint',
      ]);
    });

    it('has all steps but those of --skip', () => {
      expect(names('--skip=look', '--skip=lint')).toEqual(
        ALL.filter((name) => name !== 'look' && name !== 'lint')
      );
    });

    it('gives --shard to test-integration and to no other step', () => {
      const { run } = plan(['--shard=2/3']);
      expect(run.map((step) => step.name)).toEqual(ALL);
      for (const [i, step] of run.entries()) {
        expect(step.run).toEqual(
          step.name === 'test-integration'
            ? [...steps[i].run, '--shard=2/3']
            : steps[i].run
        );
      }
    });

    it('says what it leaves out', () => {
      expect(plan(['--skip=look']).leftOut).toEqual(['look']);
      expect(plan(['--from=smoke-install']).leftOut).toEqual(ALL.slice(0, -1));
      const { run, leftOut } = plan(['--only=test-integration', '--shard=1/2']);
      expect(run).toHaveLength(1);
      expect(leftOut).toEqual([
        ...ALL.filter((name) => name !== 'test-integration'),
        'the files of test-integration outside of shard 1/2',
      ]);
    });

    it.each([
      ['--fast', "unknown argument '--fast'"],
      ['--', "unknown argument '--'"],
      ['--only=', "unknown argument '--only='"],
      ['--only=lnt', "unknown step 'lnt'. Steps: install, "],
      ['--from=lnt', "unknown step 'lnt'"],
      ['--skip=lnt', "unknown step 'lnt'"],
      ...['0/2', '3/2', '1', '1/0', 'a/b', '1/2/3', '-1/2', '1.5/2'].map(
        (shard) => [`--shard=${shard}`, `wrong shard '${shard}'`]
      ),
      ['--skip=test-integration --shard=1/2', 'does not have that step'],
      ['--only=lint --skip=lint', 'leave no step to run'],
    ])('refuses %s', (args, message) => {
      expect(() => plan(args.split(' '))).toThrow(message);
    });
  });

  describe('summary', () => {
    it('says that all steps passed only when they did', () => {
      expect(summary('9.0', [], [])).toBe('verify: all steps passed in 9.0 s');
    });

    it('names what was left out, and what is not installed', () => {
      expect(summary('9.0', ['lint', 'look'], [])).toBe(
        'verify: passed in 9.0 s, but NOT CHECKED: lint, look.'
      );
      expect(summary('9.0', [], ['look'])).toBe(
        'verify: passed in 9.0 s, but SKIPPED: look. CI will run them.'
      );
      expect(summary('9.0', ['lint'], ['look'])).toBe(
        'verify: passed in 9.0 s, but NOT CHECKED: lint. SKIPPED: look. CI will run them.'
      );
    });
  });
});
