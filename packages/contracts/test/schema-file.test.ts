import { Ajv2020 } from 'ajv/dist/2020.js';
import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import * as contracts from '@m-control/contracts';
import { SAMPLES } from './samples.js';

/**
 * The generated JSON Schema has to accept and refuse what zod does. Otherwise a
 * client that checks with the file and the hub, which checks with zod, disagree.
 */

const file = JSON.parse(
  fs.readFileSync(
    path.resolve(__dirname, '..', 'schemas', 'contracts.schema.json'),
    'utf-8'
  )
);
// Every format here has a pattern too, and Ajv knows no format by itself.
const ajv = new Ajv2020({ validateFormats: false });
ajv.addSchema(file);

const all = contracts as unknown as Record<string, z.ZodType>;

const names = Object.keys(file.$defs);
const isSchema = (name: string) => all[name] instanceof z.ZodType;

describe.each(names.filter(isSchema))('%s in the file', (name) => {
  const validate = ajv.getSchema(`${file.$id}#/$defs/${name}`);
  const { valid, invalid } = SAMPLES[name] ?? { valid: {}, invalid: {} };

  it.each(Object.entries({ ...valid, ...invalid }))(
    'says the same as zod: %s',
    (label, sample) => {
      expect(validate?.(sample)).toBe(all[name].safeParse(sample).success);
      expect(validate?.(sample)).toBe(label in valid);
    }
  );
});

// They are written as a schema that only the table itself fits, so that every tool for
// JSON Schema can read the file.
describe.each(names.filter((name) => !isSchema(name)))(
  '%s, a table in the file',
  (name) => {
    it('can be read by a tool for JSON Schema', () => {
      const validate = ajv.getSchema(`${file.$id}#/$defs/${name}`);
      expect(validate?.(file.$defs[name].const)).toBe(true);
      expect(validate?.({})).toBe(false);
    });
  }
);

it('the tables in the file are the ones that a client depends on', () => {
  expect(names.filter((name) => !isSchema(name))).toEqual([
    'CONVERSATION_LIMITS',
    'ERROR_STATUS',
    'ROUTES',
    'SESSION_CONTENT',
    'SETTING_DEFAULTS',
    'STREAM',
    'TOPICS',
  ]);
});
