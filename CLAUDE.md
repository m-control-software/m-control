# m-control — Claude Code Context

@AGENTS.md

The import above is the canonical guide shared by every agent. Change rules
there, not here. This file only adds what is specific to Claude Code.

## Claude Code specifics

- Folders with a guide of their own have a `CLAUDE.md` with the one line
  `@AGENTS.md`. Without it, Claude Code would not load that guide.
  `test/docs.int.test.ts` checks this.
- `.claude/skills/<name>/SKILL.md` — project skills, loaded automatically.
  The list, and what each one drives, is in `AGENTS.md` → "Procedures
  (skills)"; conventions for writing one are in `.claude/skills/README.md`.
- `.claude/hooks/` — `session-start.mjs` installs dependencies and builds core, contracts and agents
  in cloud sessions, with the Node from `.nvmrc`; `format-edited-file.mjs`
  runs Prettier on TS/JS you edit. Registered in `.claude/settings.json`;
  Cursor runs the format script too, via `.cursor/hooks.json`.
  `test/agent-config.test.ts` checks both.
- `.claude/settings.json` — shared permissions and hooks for this repo.
  `.claude/settings.local.json` and `CLAUDE.local.md` are personal and
  git-ignored.
- Before reporting work as done, run `pnpm verify` and quote its summary line.
