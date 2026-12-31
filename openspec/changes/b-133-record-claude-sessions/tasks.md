# Tasks

Only after the owner has answered the four questions of the proposal. Test first, each test seen failing.

## 1. The recorder

- [ ] 1.1 From one session file to one line: only the fields of the list, stand-ins, relative times
- [ ] 1.2 A marked text in every value and every key of a file and of a log: none is in the output
- [ ] 1.3 The same run with and without a second session in another folder gives the same recording, byte for byte
- [ ] 1.4 No `.key` file is ever opened; nothing that is printed holds what was read, or the home folder
- [ ] 1.5 A word that is not on the list is `other-N`, and a name of a field that is not on it is counted; both are
      kept only by the answer at the end, in the last line
- [ ] 1.6 A file that is missing, empty, half written, too long, or of another shape gives its line and no crash
- [ ] 1.7 How `cwd` is compared: a link, another case of letters on Windows; a `play` that exists is never used
- [ ] 1.8 From the new part of a log to the shapes of its lines, with the fields of decision 5, also a line that is
      too long
- [ ] 1.9 The helper for start times, tested in CI on Windows in both PowerShells
- [ ] 1.10 The guide: the 21 situations in three parts, Enter that compares, again, skip, stop, Ctrl+C as stop,
      `--only`, and the summary with what is new, the longest on top

## 2. The check

- [ ] 2.1 `pnpm leaks` fails on a planted path (also as JSON writes it, and as a name of a project folder), mail
      address (also with `%40`) and token, each with its file and line
- [ ] 2.2 In a recording it fails on: a real PID, a real time, a word that is not on the list, a name in `dropped`
      that is neither on the list nor in `names`, a field without a rule, a missing last line, and `madeUp` without
      the name or the name without `madeUp`
- [ ] 2.3 It passes on the repository, with its exceptions listed with their reasons, and on the false alarms that the
      attack named
- [ ] 2.4 The step `leaks` in `scripts/verify-steps.mjs` and in a part of CI; the commit says its cost and what it
      prevents

## 3. Docs

- [ ] 3.1 `docs/ai/CODING-GUIDELINES.md`, where it has the golden fixtures; `docs/architecture/constraints.md` §3;
      `REVIEW.md`, also that the data of a commit is read by the reviewer
- [ ] 3.2 `CONTRIBUTING.md`, `AGENTS.md` (the command), `docs/ROADMAP.md` §7, `CHANGELOG.md`
- [ ] 3.3 The HANDOFF says what only Windows and the real recording can show (O-16)
