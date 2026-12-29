// `pnpm contracts`: writes the JSON Schema of packages/contracts, and openapi.json with the
// routes. Run it after every change of a shape, and commit both files. It builds the package first (package.json).
//
//   pnpm contracts                  refuses a changed shape with the same version
//   pnpm contracts --same-version   for a version that is not on main yet, a corrected
//                                   text, or an update of zod

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as contracts from '@m-control/contracts';
import {
  FILE,
  OPENAPI_FILE,
  openApiText,
  replaceFile,
  schemaText,
} from './contracts-schema.mjs';

const args = process.argv.slice(2);
const unknown = args.find((arg) => arg !== '--same-version');
if (unknown !== undefined) {
  console.error(
    `contracts: unknown argument '${unknown}'. Use --same-version or nothing.`
  );
  process.exit(2);
}

const inRepo = (name) => fileURLToPath(new URL(`../${name}`, import.meta.url));
/** Other line ends are no change of the contract. */
const read = (name) =>
  existsSync(inRepo(name))
    ? readFileSync(inRepo(name), 'utf-8').replaceAll('\r\n', '\n')
    : undefined;

function write(name, old, next) {
  if (next === old) {
    console.log(`contracts: ${name} is up to date.`);
    return;
  }
  mkdirSync(dirname(inRepo(name)), { recursive: true });
  writeFileSync(inRepo(name), next);
  console.log(
    `contracts: wrote ${name}, version ${contracts.CONTRACT_VERSION}. Commit it.`
  );
}

try {
  const old = read(FILE);
  const next = replaceFile(old, schemaText(contracts), {
    sameVersion: args.length > 0,
  });
  write(FILE, old, next);
  write(OPENAPI_FILE, read(OPENAPI_FILE), openApiText(next));
} catch (err) {
  console.error(`contracts: ${err.message}`);
  process.exitCode = 1;
}
