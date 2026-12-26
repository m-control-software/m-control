# Tasks

## 1. Manifest with a byte order mark

- [x] 1.1 Add a test for each scenario of the delta spec to `packages/core/test/discovery.test.ts`, and
  verify that both fail because of the mark
- [x] 1.2 Accept the mark where core loads a manifest, and verify that the tests of 1.1 pass
- [x] 1.3 Add the change to `CHANGELOG.md` under "Unreleased", and verify that `pnpm lint` passes

## 2. Templates

- [x] 2.1 Test that a tool made from each template runs with a mark in its manifest, and verify that only
  the Python one fails
- [x] 2.2 Let the Python template accept the mark, and verify that the tests of 2.1 pass

## 3. End to end

- [x] 3.1 Build `mctl`, and verify that `mctl list`, `mctl run` and `mctl doctor` accept a tool with a mark
  in its manifest
