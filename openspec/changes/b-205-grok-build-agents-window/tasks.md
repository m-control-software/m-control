# Tasks

Nothing of group 2 and later starts before the report of the probe is in and the owner has answered.

## 1. Before any code

- [x] 1.1 The probe: `scripts/probe-grok-build.mjs`, its page and its test
- [ ] 1.2 Read the report. Fill the table of decision 1 of `design.md` with the answer, and the names of the store
  into these tasks
- [ ] 1.3 Correct the deltas for that answer, and tell the owner what changed. With answer C or D: stop, and propose
  again
- [ ] 1.4 Read the vendor pages of the table in `design.md` again, and note what changed

## 2. The recording

- [ ] 2.1 `scripts/record-grok-build.mjs`, which makes every value new, with its unit tests
- [ ] 2.2 Rules for its lines in `scripts/leaks-rules.mjs`, and a test with a planted path, address and token
- [ ] 2.3 The recording of the owner in `packages/agents/test/`, read by a model that did not write the recorder

## 3. The reader

- [ ] 3.1 What leaves an entry of the store: one function, every field picked by its name, every word from a list
- [ ] 3.2 The program that reads a database: read-only, by key, the plan of each query checked, open only for one
  answer. Tests: a store without the index, a locked one, a damaged one, one of another schema
- [ ] 3.3 The reader: the app as the process, many agents in it, the last 12 hours, `held`, an agent in the cloud
- [ ] 3.4 The program is ended at its limit and started again, five times at most. A test with one that hangs
- [ ] 3.5 The version of the app, and "not verified" for a major version without a recording
- [ ] 3.6 `packages/agents/test/situations.ts` on the recording, and a test that says what a tile shows in every
  recorded situation
- [ ] 3.7 Its line in `AGENTS` of `profiles.ts`; the hub runs the source; `mctl doctor` names it
- [ ] 3.8 `scripts/measure-sessions.mjs`: what a read of this source costs

## 4. The hooks (after both parts of B-202)

- [ ] 4.1 `apps/hook/report.js`: the id and the word of a payload of this app; silence for an imported hook of Claude
- [ ] 4.2 The two events, and the rule "a hook names how a turn ended" in the hook facts, with the model test run on
  some hundred seeds
- [ ] 4.3 The new text of a hooks file as a pure function, with tests for every file that is refused
- [ ] 4.4 `mctl hub hooks install`, `remove`, `status` for Grok Build; `status` says whether an event has arrived
- [ ] 4.5 `mctl hub hooks try` through the shell that the app uses on Windows

## 5. Docs and the end

- [ ] 5.1 `packages/agents/AGENTS.md`: the rules for the store of Grok Build
- [ ] 5.2 `docs/ROADMAP.md` §3: the line of Grok Build in the matrix, with what the probe found
- [ ] 5.3 `CHANGELOG.md`, `REVIEW.md` if a rule is one that only a reviewer can judge
- [ ] 5.4 Sync the deltas and archive the change on the branch
- [ ] 5.5 `pnpm verify`, and `pnpm mutation --only=agents`
