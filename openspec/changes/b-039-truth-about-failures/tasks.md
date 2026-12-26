# Tasks

A test comes first in each group, and is seen failing for the reason that the group repairs.

## 1. Runner and discovery

- [ ] 1.1 Test events with a payload that is not an object in `packages/core/test/`, then skip them in the runner
- [ ] 1.2 Test a tools root that is a file in `packages/core/test/discovery.test.ts`, then report it like an
  invalid manifest
- [ ] 1.3 Remove `NotImplementedError` and `DiscoveryError`, also from the living documents, and correct the
  comment on `optionalConfig`

## 2. `mctl`

- [ ] 2.1 Test `list` and `doctor` after a config error, then let both say what they left out
- [ ] 2.2 Test `list`, `run` and `doctor` with a root that is a file, then word the warnings for a root too

## 3. Tools and templates

- [ ] 3.1 Test every tool and both templates with a token in a broken request, then stop quoting it
- [ ] 3.2 Test `hello-world` and `agent-status` with a reader that waits a second, then let both write everything
  before they end
- [ ] 3.3 Test answers of the wrong form, odd fields and `maxAgeHours` in `agent-status`, then repair each
- [ ] 3.4 Test settings that cannot be read, then give reading and parsing a message each
- [ ] 3.5 Correct the README of `agent-status`

## 4. Installer

- [ ] 4.1 Test the PATH entry on a registry key of its own, in Windows PowerShell 5.1 and PowerShell 7, then keep
  what is stored

## 5. Finish

- [ ] 5.1 Add the changes to `CHANGELOG.md`
- [ ] 5.2 Run `pnpm verify` and `pnpm mutation`
