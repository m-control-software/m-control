import { Ajv2020 } from 'ajv/dist/2020.js';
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

const { FILE, OPENAPI_FILE, lossyParts, openApiText, replaceFile, schemaText } =
  script as {
    FILE: string;
    OPENAPI_FILE: string;
    openApiText(schemaText: string): string;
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
    const file = fs
      .readFileSync(path.join(REPO_ROOT, FILE), 'utf-8')
      // As scripts/contracts.mjs reads it: line ends are no change.
      .replaceAll('\r\n', '\n');
    expect(
      file === schemaText(contracts),
      `${FILE} is stale: something that packages/contracts/src exports has ` +
        'changed. Run `pnpm contracts`, and add the file to your commit.'
    ).toBe(true);
  });

  it('has everything that the package exports, and the version', () => {
    const { $id, $defs } = JSON.parse(schemaText(contracts));
    const exported = Object.keys(contracts)
      .filter((name) => name !== 'CONTRACT_VERSION')
      .sort();
    expect(Object.keys($defs)).toEqual(exported);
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

/**
 * A route, a topic, the status of an error and what counts as content are no schemas,
 * but a client depends on them as much. So they are in the file too, and one check
 * covers all of it.
 */
describe('a table that the package exports', () => {
  const { A } = base;
  const route = { method: 'GET', path: '/api/a', scope: 'status', response: A };
  const table = (r: object) => ({ ...base, ROUTES: { a: r } });
  const old = schemaText(table(route));

  it('is in the file, with a schema by the name of its export', () => {
    expect(JSON.parse(old).$defs.ROUTES).toEqual({
      const: { a: { ...route, response: 'A' } },
    });
  });

  it('is a change when any part of it changes', () => {
    const B = z.object({ b: z.string() });
    const others: object[] = [
      { ...route, method: 'POST' },
      { ...route, path: '/api/b' },
      { ...route, scope: 'public' },
      { ...route, more: null },
    ];
    for (const other of others) {
      const next = schemaText(table(other));
      expect(() => replaceFile(old, next)).toThrow(/CONTRACT_VERSION/);
    }
    const both = { ...table(route), B };
    const swapped = { ...table({ ...route, response: B }), B };
    expect(() => replaceFile(schemaText(both), schemaText(swapped))).toThrow(
      /CONTRACT_VERSION/
    );
    const list = (...LIST: string[]) => schemaText({ ...base, LIST });
    expect(() => replaceFile(list('x', 'y'), list('x'))).toThrow(
      /CONTRACT_VERSION/
    );
  });

  it('is refused with a schema that is not exported', () => {
    const inline = z.object({ other: z.string() });
    // Nor a copy: it can have another meaning.
    for (const response of [inline, z.string(), A.describe('x')]) {
      expect(() => schemaText(table({ ...route, response }))).toThrow(
        /ROUTES\.a\.response: a schema that is not exported/
      );
    }
  });

  it('is refused with something that JSON cannot say', () => {
    for (const scope of [undefined, () => 'x', NaN, new Date(), 1n]) {
      expect(() => schemaText(table({ ...route, scope }))).toThrow(
        /ROUTES\.a\.scope/
      );
    }
    expect(() => schemaText({ ...base, help: () => 1 })).toThrow(
      /help: a function\. Keep it out of packages\/contracts\/src\/index\.ts/
    );
  });
});

describe('openapi.json', () => {
  const A = z.object({ a: z.string() });
  const Inner = z.object({ a: A });
  const Body = z.strictObject({ list: z.array(Inner) });
  const Word = z.string().describe('One word.');
  const Query = z.strictObject({
    a: Word,
    b: z
      .string()
      .regex(/^[a-z]{2}$/)
      .describe('Two letters.')
      .optional(),
  });
  const module = {
    ...contracts,
    A,
    Inner,
    Body,
    Word,
    Query,
    ROUTES: {
      ...contracts.ROUTES,
      look: {
        method: 'GET',
        path: '/api/look',
        scope: 'status',
        query: Query,
        response: A,
      },
      act: {
        method: 'POST',
        path: '/api/act',
        scope: 'admin',
        body: Body,
        response: A,
      },
    },
  };
  const made = () => JSON.parse(openApiText(schemaText(module)));

  it('is up to date', () => {
    const file = fs
      .readFileSync(path.join(REPO_ROOT, OPENAPI_FILE), 'utf-8')
      .replaceAll('\r\n', '\n');
    expect(
      file === openApiText(schemaText(contracts)),
      `${OPENAPI_FILE} is stale. Run \`pnpm contracts\`, and add the file to your commit.`
    ).toBe(true);
  });

  it('has every route with its scope, body, answer and error', () => {
    const { info, paths } = made();
    expect(info.version).toBe(String(contracts.CONTRACT_VERSION));
    expect(Object.keys(paths)).toEqual(
      Object.values(module.ROUTES).map((route) => route.path)
    );
    const json = (name: string) => ({
      'application/json': { schema: { $ref: `#/components/schemas/${name}` } },
    });
    expect(paths['/api/act']).toEqual({
      post: {
        operationId: 'act',
        description: 'Needs the scope "admin".',
        security: [{ device: ['admin'] }],
        requestBody: { required: true, content: json('Body') },
        responses: {
          200: { description: 'It worked.', content: json('A') },
          default: { description: 'It failed.', content: json('ApiError') },
        },
      },
    });
    expect(paths['/api/health'].get.description).toContain('public');
    expect(paths['/api/health'].get).not.toHaveProperty('requestBody');
  });

  it('has the parameters of a route with a query, and of no other', () => {
    const { paths } = made();
    expect(paths['/api/look'].get.parameters).toEqual([
      {
        name: 'a',
        in: 'query',
        required: true,
        schema: { $ref: '#/components/schemas/Word' },
      },
      {
        name: 'b',
        in: 'query',
        required: false,
        description: 'Two letters.',
        schema: { type: 'string', pattern: '^[a-z]{2}$' },
      },
    ]);
    expect(paths['/api/health'].get).not.toHaveProperty('parameters');
    expect(paths['/api/act'].post).not.toHaveProperty('parameters');
  });

  it('says what a conversation is asked for with', () => {
    const { get } = made().paths[contracts.ROUTES.sessionConversation.path];
    const names = get.parameters.map(
      (p: { name: string; required: boolean }) => [p.name, p.required]
    );
    expect(Object.fromEntries(names)).toEqual({
      session: true,
      before: false,
      after: false,
    });
  });

  it('says how a credential is sent, and which routes need none', () => {
    const { paths, components } = made();
    expect(components.securitySchemes.device).toMatchObject({
      type: 'http',
      scheme: 'bearer',
    });
    expect(paths['/api/health'].get.security).toEqual([]);
    expect(paths['/api/sign-in'].post.security).toEqual([]);
  });

  it('has the shapes that the routes reach, and no others', () => {
    const file = made();
    const { schemas } = file.components;
    expect(Object.keys(schemas).sort()).toEqual(
      [
        ...['A', 'ApiError', 'Body', 'ErrorCode', 'Health', 'Inner'],
        ...['SignIn', 'SignedIn', 'Device', 'Scope', 'Id'],
        ...['SettingsChange', 'SharedSettings', 'Word', 'Time'],
        ...[
          'SessionActed',
          'SessionAction',
          'SessionConversation',
          'ConversationCursor',
          'ConversationEntry',
        ],
        ...['ConversationSaid', 'ConversationCall', 'ConversationQuestion'],
        ...['ConversationResult', 'ConversationNote'],
        ...['HookEvent', 'HookEventTaken', 'HookWord'],
      ].sort()
    );
    const references = JSON.stringify(file).match(/"\$ref":"[^"]+"/g) ?? [];
    expect(references.length).toBeGreaterThan(6);
    for (const reference of references) {
      const [, name] = /#\/components\/schemas\/(\w+)"$/.exec(reference) ?? [];
      expect(schemas, reference).toHaveProperty(name);
    }
  });
});

describe('the version', () => {
  it.each([0, -1, NaN, 1.5, '2', undefined])(
    'is refused when it is %s',
    (CONTRACT_VERSION) => {
      expect(() => schemaText({ ...base, CONTRACT_VERSION })).toThrow(
        /CONTRACT_VERSION has to be a whole number from 1/
      );
    }
  );
});

describe('a new file', () => {
  const old = schemaText(base);

  it('is written when nothing has changed', () => {
    expect(replaceFile(old, old)).toBe(old);
  });

  // Nobody could tell whether the version was raised.
  it('is refused when there is no old one', () => {
    expect(() => replaceFile(undefined, old)).toThrow(/git checkout/);
    expect(() => replaceFile(undefined, old, { sameVersion: true })).toThrow(
      /git checkout/
    );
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

// zod and JSON Schema both count the entries of a list. The length of a text they count
// differently, see below.
describe('a limit on the length of a list', () => {
  const list = z.array(z.string());
  const limits: Record<string, z.ZodType> = {
    'at least two': list.min(2),
    'at most two': list.max(2),
    'exactly two': list.length(2),
    'not empty': list.nonempty(),
    'both ways': z.object({ a: list.min(1).max(2) }).shape.a,
  };

  it.each(Object.entries(limits))('is in the file: %s', (_name, X) => {
    const file = JSON.parse(schemaText({ ...base, X }));
    const validate = new Ajv2020().compile({ ...file, $ref: '#/$defs/X' });
    for (const sample of [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], 'ab', null]) {
      expect(validate(sample), JSON.stringify(sample)).toBe(
        X.safeParse(sample).success
      );
    }
  });

  it('is refused with a condition of its own', () => {
    const X = list.max(2, { when: () => false } as object);
    expect(lossyParts(X, 'X')).toEqual(['X: max_length with when']);
  });
});

// Both read a small part of the patterns in the same way: letters, digits, lists of them, how
// often, and a dot with a backslash, from the beginning to the end.
describe('a pattern of its own', () => {
  it('is in the file', () => {
    const X = z.string().regex(/^[0-9a-f]{2}\.(0|[1-9][0-9]{0,3})$/);
    const file = JSON.parse(schemaText({ ...base, X }));
    const validate = new Ajv2020().compile({ ...file, $ref: '#/$defs/X' });
    for (const sample of ['a1.0', 'a1.9999', 'a1.01', 'a1x0', 'a1.0\n', '', 1])
      expect(validate(sample), JSON.stringify(sample)).toBe(
        X.safeParse(sample).success
      );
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
    'an exact length': text.length(9),
    'a minimum length above 1': text.min(2),
    'a regular expression with a flag': text.regex(/^x$/i),
    'a pattern that fits anywhere': text.regex(/x/),
    'a pattern with any character': text.regex(/^.$/),
    'a pattern with everything but one': text.regex(/^[^x]$/),
    'a pattern with a class': text.regex(/^\w$/),
    'a pattern that looks ahead': text.regex(/^(?=x)x$/),
    'a custom type': z.custom(() => true),
    'a type of its own in meta': text.meta({ type: 'number' }),
    'an id in meta': text.meta({ id: 'Inner' }),
    // The types of zod refuse the next three; a cast does not.
    'a check with when': z.number().gt(1, { when: () => false } as object),
    'a minimum length with when': text.min(1, {
      when: () => false,
    } as object),
    'a uuid with another pattern': z.uuid({ pattern: /x/ } as object),
    'a uuid with a function': z.stringFormat('uuid', () => true),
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

  it('is a schema that uses itself and is not exported', () => {
    const Tree = z.object({
      get kids() {
        return z.array(Tree);
      },
    });
    expect(() => schemaText({ ...base, X: z.object({ t: Tree }) })).toThrow(
      /X: a schema that uses itself/
    );
    expect(schemaText({ ...base, Tree })).toContain('"#/$defs/Tree"');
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
      i: z.string().meta({ title: 'x', description: 'x', examples: ['x'] }),
    });
    expect(lossyParts(fine, 'X')).toEqual([]);
  });
});
