// The JSON Schema of packages/contracts, made from its zod schemas.
// scripts/contracts.mjs (`pnpm contracts`) writes it, and
// test/contracts-schema.test.ts fails when the file in git is stale.
//
// The file has to accept and refuse exactly what zod does. So it describes what goes
// into the parser, not what comes out: `z.object` takes a field that it does not
// know and drops it, and only `z.strictObject` refuses one.

import { createHash } from 'node:crypto';
import { z } from 'zod';

/** From the root of the repo. */
export const FILE = 'packages/contracts/schemas/contracts.schema.json';

/** The routes of FILE in the form that most tools for HTTP read. Made from it alone. */
export const OPENAPI_FILE = 'packages/contracts/schemas/openapi.json';

const ID = 'urn:m-control:contracts:';

/**
 * What a schema may be made of. zod leaves out of the JSON Schema what that cannot
 * say, without a word, so everything else is refused here. Add a kind when a shape
 * needs it and both sides then really agree. Two that do not: a maximum length of a text
 * (zod counts UTF-16 units, JSON Schema characters), and most regular expressions, see OWN_PATTERN.
 */
const TYPES = [
  'array',
  'boolean',
  'enum',
  'literal',
  'null',
  'nullable',
  'number',
  'object',
  'optional',
  'string',
  'union',
];
/** The formats with a pattern that says all of it, and that pattern. */
const FORMATS = {
  uuid: String(z.uuid()._zod.def.pattern),
  datetime: String(z.iso.datetime()._zod.def.pattern),
};
/**
 * A pattern that every reader of the file takes as zod does: from `^` to `$`, of letters, digits,
 * lists of them, groups, how often, and a dot with a backslash. No flag, which the file cannot say.
 */
const OWN_PATTERN = /^\/\^(?:[\w()|?+*{},-]|\[[\w-]+\]|\\\.)+\$\/$/;
/** What `.meta()` may add. Anything else would replace what zod has written. */
const META = ['description', 'title', 'examples'];
/** zod gives a minimum length this `when` by itself. Another one can skip the check. */
const OWN_WHEN = z.string().min(1)._zod.def.checks[0]._zod.def.when;

const NAMES = {
  custom: 'refine, superRefine or check',
  overwrite: 'a change of the value, such as trim',
};

/** The checks on the length of a list. JSON Schema has the same three. */
const LIST_LENGTH = ['min_length', 'max_length', 'length_equals'];

/** What a check on a `type` does that JSON Schema does not say, or undefined. */
function lossyCheck(type, { check, format, minimum, pattern, fn, when }) {
  if (when !== undefined && when !== OWN_WHEN) return `${check} with when`;
  if (type === 'array' && LIST_LENGTH.includes(check)) return undefined;
  switch (check) {
    case 'greater_than':
    case 'less_than':
    case 'number_format':
      return undefined;
    case 'min_length':
      return minimum <= 1 ? undefined : 'a minimum length above 1';
    case 'string_format':
      return fn === undefined &&
        (format === 'regex'
          ? OWN_PATTERN.test(String(pattern))
          : format in FORMATS && String(pattern) === FORMATS[format])
        ? undefined
        : `the format ${format}, or a pattern that not everybody reads in the same way`;
    default:
      return NAMES[check] ?? check;
  }
}

/** The schemas inside of one, each with what to add to the path. */
function children(def) {
  switch (def.type) {
    case 'object': {
      const fields = Object.entries(def.shape).map(([k, v]) => [`.${k}`, v]);
      const { catchall } = def;
      // `never` is how zod writes a strict object.
      return catchall && catchall._zod.def.type !== 'never'
        ? [...fields, ['.*', catchall]]
        : fields;
    }
    case 'array':
      return [['[]', def.element]];
    case 'union':
      return def.options.map((option, i) => [`|${i}`, option]);
    case 'nullable':
    case 'optional':
      return [['', def.innerType]];
    default:
      return [];
  }
}

/**
 * Everything in a schema that JSON Schema cannot say, as `<path>: <what>`. It looks
 * into every schema that this one uses, and at each of them once.
 */
export function lossyParts(schema, name, seen = new Set()) {
  if (seen.has(schema)) return [];
  seen.add(schema);
  const { def } = schema._zod;
  // A type that is not allowed can hide anything, so nothing below it matters.
  if (!TYPES.includes(def.type)) return [`${name}: ${def.type}`];

  // z.uuid() and z.int() are a check themselves; others have a list of them.
  const checks = [def, ...(def.checks ?? []).map((c) => c._zod.def)]
    .filter((d) => d.check !== undefined)
    .map((d) => lossyCheck(def.type, d));
  const meta = Object.keys(schema.meta() ?? {});
  return [
    ...(def.coerce ? ['coerce'] : []),
    ...meta.filter((k) => !META.includes(k)).map((k) => `meta with ${k}`),
    ...checks.filter((what) => what !== undefined),
  ]
    .map((what) => `${name}: ${what}`)
    .concat(
      children(def).flatMap(([path, child]) =>
        lossyParts(child, name + path, seen)
      )
    );
}

/**
 * A table that the package exports, such as the routes, with every schema in it by the
 * name of its export. `lost` gets what a client could not see in the file.
 */
function tableData(value, path, names, lost) {
  if (value instanceof z.ZodType) {
    if (names.has(value)) return names.get(value);
    lost.push(
      `${path}: a schema that is not exported. Export it from packages/contracts/src, and use that one`
    );
  } else if (Array.isArray(value)) {
    return value.map((v, i) => tableData(v, `${path}[${i}]`, names, lost));
  } else if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        tableData(v, `${path}.${k}`, names, lost),
      ])
    );
  } else if (
    value === null ||
    ['string', 'boolean'].includes(typeof value) ||
    Number.isFinite(value)
  ) {
    return value;
  } else {
    lost.push(
      typeof value === 'function'
        ? `${path}: a function. Keep it out of packages/contracts/src/index.ts`
        : `${path}: ${typeof value}, which is no JSON`
    );
  }
}

function refuse(lost) {
  if (lost.length === 0) return;
  throw new Error(
    `The file cannot say this, so a client would accept other data than the hub, or miss a change:\n` +
      lost.map((line) => `  ${line}\n`).join('') +
      'Write it without that, or let the hub check it after parsing. See packages/contracts/AGENTS.md.'
  );
}

/** The text of the file for a module like packages/contracts/src/index.ts. */
export function schemaText({ CONTRACT_VERSION: version, ...contracts }) {
  if (!Number.isSafeInteger(version) || version < 1) {
    throw new Error(
      `CONTRACT_VERSION has to be a whole number from 1, but it is ${version}. Correct it in packages/contracts/src/version.ts.`
    );
  }
  // Everything that is exported, so that nothing can be forgotten. Sorted, because
  // Node lists the exports of a module by name, and Vitest does not.
  const exported = Object.entries(contracts).sort(([a], [b]) =>
    a < b ? -1 : 1
  );
  const schemas = exported.filter(([, value]) => value instanceof z.ZodType);
  const names = new Map(schemas.map(([name, schema]) => [schema, name]));
  const lost = schemas.flatMap(([name, schema]) => lossyParts(schema, name));
  const tables = exported
    .filter(([, value]) => !names.has(value))
    .map(([name, value]) => [name, tableData(value, name, names, lost)]);
  refuse(lost);

  const registry = z.registry();
  for (const [name, schema] of schemas) registry.add(schema, { id: name });
  const made = z.toJSONSchema(registry, {
    io: 'input',
    uri: (name) => `#/$defs/${name}`,
  }).schemas;
  // zod puts a schema that uses itself and has no name into a part of its own.
  refuse(
    schemas
      .map(([name]) => name)
      .filter((n) => JSON.stringify(made[n]).includes('#/$defs/__shared'))
      .map(
        (n) =>
          `${n}: a schema that uses itself and is not exported. Export it from packages/contracts/src`
      )
  );
  for (const [name] of schemas) {
    // The file has one of each, for all of them.
    delete made[name].$schema;
    delete made[name].$id;
  }
  const constants = Object.fromEntries(
    tables.map(([name, data]) => [name, { const: data }])
  );
  const $defs = Object.fromEntries(
    exported.map(([name]) => [name, constants[name] ?? made[name]])
  );

  const digest = createHash('sha256')
    .update(JSON.stringify($defs))
    .digest('hex');
  const file = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${ID}${version}`,
    // Next to the version, and different for other content: when two branches raise the
    // version to the same number, git reports a conflict here.
    $comment: `Generated by \`pnpm contracts\`, do not edit. Content: ${digest}`,
    $defs,
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * The text of OPENAPI_FILE for the text of FILE. It has no guard of its own: all of it comes
 * from there, where a change without a new version is refused.
 */
export function openApiText(text) {
  const { $id, $comment, $defs } = JSON.parse(text);
  const schemas = {};
  /** A reference to a shape. It takes along whatever the shape refers to. */
  const refer = (name) => {
    if (!(name in schemas)) {
      // First, because a shape can refer to itself.
      schemas[name] = undefined;
      schemas[name] = JSON.parse(JSON.stringify($defs[name]), (key, value) =>
        key === '$ref' ? refer(value.slice('#/$defs/'.length)).$ref : value
      );
    }
    return { $ref: `#/components/schemas/${name}` };
  };
  const json = (name) => ({ 'application/json': { schema: refer(name) } });

  /** The fields of a query, each as a parameter with its shape. */
  const parameters = (name) => {
    const { properties, required = [] } = $defs[name];
    return Object.entries(properties).map(([field, shape]) => {
      const { description, ...schema } = shape;
      return {
        name: field,
        in: 'query',
        required: required.includes(field),
        ...(description && { description }),
        schema: schema.$ref
          ? refer(schema.$ref.slice('#/$defs/'.length))
          : schema,
      };
    });
  };

  const paths = {};
  for (const [name, route] of Object.entries($defs.ROUTES.const)) {
    paths[route.path] ??= {};
    paths[route.path][route.method.toLowerCase()] = {
      operationId: name,
      description:
        route.scope === 'public'
          ? 'This route is public.'
          : [
              `Needs the scope "${route.scope}".`,
              $defs[route.query]?.description,
            ]
              .filter(Boolean)
              .join(' '),
      security: route.scope === 'public' ? [] : [{ device: [route.scope] }],
      ...(route.query && { parameters: parameters(route.query) }),
      ...(route.body && {
        requestBody: { required: true, content: json(route.body) },
      }),
      responses: {
        200: { description: 'It worked.', content: json(route.response) },
        default: { description: 'It failed.', content: json('ApiError') },
      },
    };
  }
  const file = {
    openapi: '3.1.0',
    info: {
      title: 'The hub of m-control',
      version: $id.slice(ID.length),
      description: $comment,
    },
    paths,
    components: {
      schemas,
      securitySchemes: {
        device: {
          type: 'http',
          scheme: 'bearer',
          description:
            'The credential of a device, in the header Authorization and nowhere else.',
        },
      },
    },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** The version in the text of a file, or undefined when it is not one of ours. */
function versionOf(text) {
  try {
    const { $id } = JSON.parse(text);
    const version = Number(String($id).slice(ID.length));
    return String($id).startsWith(ID) && Number.isSafeInteger(version)
      ? version
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The text to write in place of `old`. It throws when the content has changed and the
 * version has not: a dashboard that is open would go on with the old ones.
 */
export function replaceFile(old, next, { sameVersion = false } = {}) {
  if (old === next) return next;
  const before = old === undefined ? undefined : versionOf(old);
  const now = versionOf(next);
  if (before === undefined) {
    throw new Error(
      `${FILE} ${old === undefined ? 'is missing' : 'cannot be read, perhaps after a merge'}, so nobody can tell whether the version was raised. ` +
        `Take the one of main (git fetch, then git checkout origin/main -- ${FILE}), and run pnpm contracts again.`
    );
  }
  if (now < before) {
    throw new Error(
      `CONTRACT_VERSION is ${now}, lower than ${before} in ${FILE}. Raise it to ${before + 1} in packages/contracts/src/version.ts.`
    );
  }
  if (now === before && !sameVersion) {
    throw new Error(
      `The contract has changed, but CONTRACT_VERSION is still ${now}. Raise it to ${now + 1} in packages/contracts/src/version.ts.\n` +
        `Only when version ${now} is not on main yet, or when nothing but a text was corrected, run pnpm contracts --same-version.`
    );
  }
  return next;
}
