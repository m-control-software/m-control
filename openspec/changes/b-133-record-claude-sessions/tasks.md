# Tasks

Only after the owner has answered the four questions of the proposal. Test first, each test seen failing.

## 1. The recorder

- [ ] 1.1 From one session file to one line: only the fields of the list, stand-ins, relative times, `dropped`
- [ ] 1.2 A marked text in every value and every key of a file and of a log: none is in the output
- [ ] 1.3 No `.key` file is ever opened, and no message of an error holds what was read
- [ ] 1.4 A word that is not on the list is `other-N`, and kept only by the answer at the end
- [ ] 1.5 A file that is missing, empty, half written, too long, or of another shape gives its line and no crash
- [ ] 1.6 Only sessions whose folder is `play` are followed
- [ ] 1.7 From the new part of a log to the shapes of its lines, also a line that is too long
- [ ] 1.8 The helper for start times, tested in CI on Windows in both PowerShells
- [ ] 1.9 The guide: the 15 situations, Enter, again, skip, stop, `--only`, and the summary with every different text

## 2. The check

- [ ] 2.1 `pnpm leaks` fails on a planted path, mail address and token, each with its file and line
- [ ] 2.2 It fails on a recording with a value that is not on the list, and on `madeUp` without the name, or the name
      without `madeUp`
- [ ] 2.3 It passes on the repository, with its exceptions listed with their reasons
- [ ] 2.4 The step `leaks` in `scripts/verify-steps.mjs` and in a part of CI; the commit says its cost and what it
      prevents

## 3. For the tests of B-109 and B-203

- [ ] 3.1 `example.made-up.jsonl`, and the reader of recordings with its tests
- [ ] 3.2 A reused PID made from the example, named and marked as made up

## 4. Docs

- [ ] 4.1 `docs/ai/CODING-GUIDELINES.md`, where it has the golden fixtures; `docs/architecture/constraints.md` §3; `REVIEW.md`
- [ ] 4.2 `CONTRIBUTING.md` ("CI pipeline"), `AGENTS.md` (the command), `docs/ROADMAP.md` §7, `CHANGELOG.md`
- [ ] 4.3 The HANDOFF says what only Windows and the real recording can show (O-16)
