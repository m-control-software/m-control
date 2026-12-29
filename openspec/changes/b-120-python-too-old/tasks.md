# Tasks

## 1. The runner

- [ ] 1.1 Test the reading and the comparison of versions, and a crash with a Python that is too old, new enough or
  of unknown version, in `packages/core/test/`, and see them fail
- [ ] 1.2 Look at the version after a crash of a Python tool, and say what is wrong and what to do

## 2. `mctl doctor`

- [ ] 2.1 Test each scenario of the delta of `cli` in `apps/mctl/test/`, and see them fail
- [ ] 2.2 Show the version of Python, and report one that is too old or that cannot be read

## 3. Finish

- [ ] 3.1 Test that the oldest Python is the same in the code, `.python-version`, `tools/AGENTS.md`, `ruff.toml` and the
  spec
- [ ] 3.2 Try both commands of the built bundle with a Python that is too old
- [ ] 3.3 Add the change to `CHANGELOG.md`
