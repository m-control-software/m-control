# Tasks

A test comes first in each group, and is seen failing.

## 1. Boundaries

- [x] 1.1 Add the forms inside `declare module` and the calls of `getBuiltinModule` to `test/boundaries.int.test.ts`,
  then turn on both options in `scripts/boundaries.mjs`. The new cases fail before and pass after
- [x] 1.2 Write down what stays unseen in the header of `scripts/boundaries.mjs` and in the table of
  `docs/architecture/constraints.md`

## 2. The package

- [x] 2.1 Create `packages/contracts` with `package.json`, `tsconfig.json`, `AGENTS.md` and `CLAUDE.md`, and declare
  zod and the package in the root. `pnpm install --frozen-lockfile`, `pnpm boundaries` and `pnpm audit` pass
- [x] 2.2 Add the alias to `vitest.config.mts` and the root `tsconfig.json`, and the package to the lists in
  `test/test-projects.int.test.ts`, `test/eslint-config.int.test.ts` and `test/format-script.int.test.ts`. The three
  tests pass
- [x] 2.3 Name the new guide in the root `AGENTS.md`, `.github/copilot-instructions.md`, `docs/README.md`,
  `ONBOARDING.md`, `README.md` and `docs/architecture/constraints.md`. `test/docs.int.test.ts` passes

## 3. The shapes

Each with valid and invalid samples in `packages/contracts/test/`, and a test that every exported schema has both.

- [x] 3.1 Ids, times and `AgentSession` with `SESSION_CONTENT`
- [x] 3.2 Scopes, `Device`, the types of a route and a topic, and health. A type test shows that a missing scope does
  not compile, and a test has the full list of routes and topics with their scopes
- [x] 3.3 The stream messages and the cursor
- [x] 3.4 The base of an action, and the error with its codes and their HTTP statuses
- [x] 3.5 `test/statuses.test.ts` in the root compares the statuses here with those of `packages/tokens`, both ways

## 4. The JSON Schema file

- [ ] 4.1 Test the generator: every exported schema is in it, a changed shape with the same version is refused, and
  `--same-version` lets it through. Then write `scripts/contracts-schema.mjs` and `pnpm contracts`
- [ ] 4.2 Generate `packages/contracts/schemas/contracts.schema.json`. A unit test fails when it is stale: change a
  schema and see it fail
- [ ] 4.3 Check every sample of group 3 with zod and with Ajv against the file. Both say the same
- [ ] 4.4 Test that no schema has a default, a transform, a catch or a refinement

## 5. The built package

- [ ] 5.1 An integration test builds the package into a temporary folder and loads it with `import` and with `require`.
  The link to zod is a junction, so that it also works on Windows without administrator rights
- [ ] 5.2 A test compiles code with `process`, `Buffer` and `node:fs` with the settings of the package. It has to fail

## 6. Documents

- [ ] 6.1 ROADMAP §3, §5 and §6, and `docs/design/README.md`: name the right part where they say B-104. In §3, the
  layout says that the package exists, and the sketch of the session points to the spec
- [ ] 6.2 `AGENTS.md`: the package, the spec and `pnpm contracts`. `CONTRIBUTING.md`: what the unit tests check, and
  what to do when the file is stale. `REVIEW.md`: a changed shape without a raised version
- [ ] 6.3 Add the author of a client of the hub to the rule in `openspec/config.yaml`
- [ ] 6.4 Add the package to `CHANGELOG.md`

## 7. Finish

- [ ] 7.1 Run `pnpm format` and every step of `pnpm verify`

## Workflow follow-up

- Archive the change on the branch, with the spec synced.
- Tell the orchestrator which rules of `design.md` belong into B-104, B-105, B-109, B-114 and B-115.
