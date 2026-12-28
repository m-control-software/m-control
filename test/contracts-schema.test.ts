import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as contracts from '@m-control/contracts';
// @ts-expect-error a script, so it has no types
import * as script from '../scripts/contracts-schema.mjs';

/**
 * scripts/contracts-schema.mjs makes the JSON Schema of packages/contracts, and
 * `pnpm contracts` writes it. The file is in git, so that every change of a shape
 * shows in the diff. This test is what fails when it is stale.
 */

const { FILE, lossyParts, replaceFile, schemaText } = script as {
  FILE: string;
  lossyParts(schema: z.ZodType, name: string): string[];
  replaceFile(
    old: string | undefined,
    next: string,
    options?: { sameVersion?: boolean }
  ): string;
  schemaText(contracts: object): string;
};

const REPO_ROOT = path.resolve(__dirname, '..');
const base = { CONTRACT_VERSION: 3, A: z.object({ a: z.string() }) };
const changed = { ...base, A: z.object({ a: z.string(), b: z.string() }) };

describe('the generated file', () => {
  it('is up to date', () => {
    const file = fs.readFileSync(path.join(REPO_ROOT, FILE), 'utf-8');
    expect(
      file === schemaText(contracts),
      `${FILE} is stale: a shape or the version in packages/contracts/src has ` +
        'changed. Run `pnpm contracts`, and add the file to your commit.'
    ).toBe(true);
  });

  it('has every schema that the package exports, and the version', () => {
    const { $id, $defs } = JSON.parse(schemaText(contracts));
    const exported = Object.entries<unknown>(contracts)
      .filter(([, value]) => value instanceof z.ZodType)
      .map(([name]) => name);
    expect(Object.keys($defs).sort()).toEqual(exported.sort());
    expect($id).toBe(`urn:m-control:contracts:${contracts.CONTRACT_VERSION}`);
  });

  it('does not depend on the order of the exports', () => {
    const reversed = Object.fromEntries(Object.entries(contracts).reverse());
    expect(schemaText(reversed)).toBe(schemaText(contracts));
  });

  it('names a schema inside of another one, and does not repeat it', () => {
    const B = z.object({ inner: base.A, list: z.array(base.A).nullable() });
    const { $defs } = JSON.parse(schemaText({ ...base, B }));
    expect($defs.B.properties.inner).toEqual({ $ref: '#/$defs/A' });
    expect(JSON.stringify($defs.B)).not.toContain('"a"');
  });
});

describe('a new file', () => {
  const old = schemaText(base);

  it('is written when there is none, or when nothing has changed', () => {
    expect(replaceFile(undefined, old)).toBe(old);
    expect(replaceFile(old, old)).toBe(old);
  });

  it('is refused when a shape has changed and the version has not', () => {
    const next = schemaText(changed);
    expect(() => replaceFile(old, next)).toThrow(/CONTRACT_VERSION.*to 4/s);
    expect(() => replaceFile(old, next)).toThrow(/--same-version/);
  });

  it('is written with a raised version, or with --same-version', () => {
    const raised = schemaText({ ...changed, CONTRACT_VERSION: 4 });
    expect(replaceFile(old, raised)).toBe(raised);
    const same = schemaText(changed);
    expect(replaceFile(old, same, { sameVersion: true })).toBe(same);
  });

  it('is refused with a lower version, whatever the option', () => {
    const lower = schemaText({ ...changed, CONTRACT_VERSION: 2 });
    expect(() => replaceFile(old, lower, { sameVersion: true })).toThrow(
      /lower/
    );
  });

  it('is refused when the old one cannot be read, and not overwritten', () => {
    expect(() => replaceFile('<<<<<<< HEAD', old)).toThrow(/git/);
    expect(() => replaceFile('{}', old)).toThrow(/git/);
  });
});

describe('what JSON Schema cannot say', () => {
  const text = z.string();
  const bad: Record<string, z.ZodType> = {
    'a default': text.default('x'),
    'a prefault': text.prefault('x'),
    'a catch': text.catch('x'),
    'a transform': text.transform(Number),
    'a pipe': text.pipe(z.string()),
    'a preprocess': z.preprocess(String, text),
    'a refinement': text.refine(() => true),
    'a superRefine': text.superRefine(() => {}),
    'a check': text.check(() => {}),
    'a trim': text.trim(),
    'a lower case': text.toLowerCase(),
    'a coerced number': z.coerce.number(),
    'a format without a pattern': z.url(),
    'a readonly': text.readonly(),
    'a maximum length': text.max(9),
    'a regular expression': text.regex(/^x/i),
    'a custom type': z.custom(() => true),
    'a date': z.date(),
  };
  const places: Record<string, (inner: z.ZodType) => z.ZodType> = {
    'by itself': (inner) => inner,
    'in an object': (inner) => z.object({ a: inner }),
    'in a strict object': (inner) => z.strictObject({ a: inner }),
    'in an array': (inner) => z.array(inner),
    'in an optional field': (inner) => z.object({ a: inner.optional() }),
    'in a nullable field': (inner) => z.object({ a: inner.nullable() }),
    'in a union': (inner) => z.union([z.number(), inner]),
    'in a discriminated union': (inner) =>
      z.discriminatedUnion('t', [
        z.object({ t: z.literal('a') }),
        z.object({ t: z.literal('b'), a: inner }),
      ]),
    'in the rest of an object': (inner) => z.object({}).catchall(inner),
    'deep inside': (inner) =>
      z.object({ a: z.array(z.object({ b: inner.nullable() })) }),
  };

  describe.each(Object.keys(places))('%s', (place) => {
    it.each(Object.keys(bad))('%s is found', (name) => {
      const schema = places[place](bad[name]);
      expect(lossyParts(schema, 'X')).not.toEqual([]);
      expect(() => schemaText({ ...base, X: schema })).toThrow(/X/);
    });
  });

  it('is found in an object as a whole, in a referenced schema too', () => {
    const Whole = z.object({ a: text }).refine(() => true);
    expect(lossyParts(z.object({ x: z.array(Whole) }), 'X')).toEqual([
      'X.x[]: refine, superRefine or check',
    ]);
    // Not exported, so only the schema that uses it leads to it.
    expect(() => schemaText({ ...base, X: z.array(Whole) })).toThrow(/X\[\]/);
  });

  it('is found behind a schema that is seen a second time', () => {
    const shared = z.object({ a: text.default('x') });
    const schema = z.object({ one: shared, two: shared });
    expect(lossyParts(schema, 'X')).toEqual(['X.one.a: default']);
  });

  it('names the place, and what to do', () => {
    const X = z.object({ list: z.array(text.default('x')) });
    expect(() => schemaText({ ...base, X })).toThrow(
      /X\.list\[\]: default[\s\S]*packages\/contracts\/AGENTS\.md/
    );
  });

  it('is not in what is used today', () => {
    const fine = z.strictObject({
      a: z.string().min(1).nullable(),
      b: z.uuid(),
      c: z.iso.datetime(),
      d: z.int().positive(),
      e: z.enum(['x', 'y']).exclude(['x']),
      f: z.array(z.boolean()),
      h: z.literal('x').describe('text'),
    });
    expect(lossyParts(fine, 'X')).toEqual([]);
  });
});
