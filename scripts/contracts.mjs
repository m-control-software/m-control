// `pnpm contracts`: writes the JSON Schema of packages/contracts. Run it after every
// change of a shape, and commit the file. It builds the package first (package.json).
//
//   pnpm contracts                  refuses a changed shape with the same version
//   pnpm contracts --same-version   for a version that is not on main yet, a corrected
//                                   text, or an update of zod

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as contracts from '@m-control/contracts';
import { FILE, replaceFile, schemaText } from './contracts-schema.mjs';

const args = process.argv.slice(2);
const unknown = args.find((arg) => arg !== '--same-version');
if (unknown !== undefined) {
  console.error(
    `contracts: unknown argument '${unknown}'. Use --same-version or nothing.`
  );
  process.exit(2);
}

const file = fileURLToPath(new URL(`../${FILE}`, import.meta.url));
// Other line ends are no change of the contract.
const old = existsSync(file)
  ? readFileSync(file, 'utf-8').replaceAll('\r\n', '\n')
  : undefined;
try {
  const next = replaceFile(old, schemaText(contracts), {
    sameVersion: args.length > 0,
  });
  if (next === old) {
    console.log(`contracts: ${FILE} is up to date.`);
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, next);
    console.log(
      `contracts: wrote ${FILE}, version ${contracts.CONTRACT_VERSION}. Commit it.`
    );
  }
} catch (err) {
  console.error(`contracts: ${err.message}`);
  process.exitCode = 1;
}
