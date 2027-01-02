# apps/hook — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. `report.js` is what an agent, such as Claude Code, runs for a hook of
m-control. What it promises is the spec `agent-hooks`. What an event may do to a session: `packages/agents/AGENTS.md`.

## Rules

- **It is one file, and it imports Node built-ins only.** An agent starts it on every event and waits for it, so what it loads is time that an agent
  stands still. A built-in that is not always needed is loaded where it is used. No build makes it: the installer copies it, and the launcher loads it
  with `require()`, so it is CommonJS and never `require.main`.
- **It prints nothing and ends with 0, whatever happens.** Claude Code reads the output of a `PermissionRequest` hook as the decision, and that of others as text
  for the model. An error here is nothing that the agent or its user can do anything about. `mctl hub hooks try` is how somebody finds out what is wrong.
- **It starts no program and looks up no process.** The hooks of `agent-status` did, and took 3.5 to 5.4 s on Windows.
- **Three words leave it, each picked by its name and checked for its shape.** A payload has prompts, commands, paths and, for Cursor, the mail address of the user.
  Never send a field because it "looks harmless", never the whole payload, and never the name of a tool. Nothing of it goes into a file, also not to look for a fault.
- **No credential is here, in an argument, a variable or a settings file.** The hub gives one for each event over the local channel, and only when its answer has the
  proof that is in `hub.json`. Before that, nothing is sent but the question. Anybody can have that channel or the port while no hub runs.
- **Every wait has a limit,** and all of them together have one second. Whatever is read from somebody else has a limit too, files as well: the state folder can be one that
  a variable names.
- **No timer runs while a synchronous call does,** so such a call may never wait for somebody. `hub.json` is opened without waiting (`O_NONBLOCK`, for a pipe), and read only
  when it is a plain file below 64 kB. The others (`existsSync`, `realpathSync`, the handle of the folder) only ask the disk. An asynchronous read would be no better: `process.exit()`
  waits for it.
- **What it cannot promise:** a disk or a share that does not answer holds up every call, and nothing in this process ends that. The same disk holds the launcher and this file, unless
  `M_CONTROL_STATE_DIR` names another one. Then the agent ends the hook, after the time limit in its settings. Nor can it do anything about what the environment tells Node to do before the program
  starts, such as `NODE_OPTIONS`.
- **Never the usual agent of `http`:** the environment of an agent can tell it to use a proxy, which would get the credential.
- **It knows no event.** What one means is a list in `packages/agents`, so a new event needs no new program.
- **The next agent is a line in `FIELDS`:** the names of its three fields. They differ: the Agents window of Grok Build has `conversation_id`, and Grok Build in a
  terminal `hookEventName` and `sessionId`. Add what tells it from the others to `isOther()`, because agents run each other's hooks.
- **Two things are written here a second time,** because core cannot be imported: the state folder and the name of the channel. Change both together;
  `test/hook.test.ts` and `test/hook.int.test.ts` compare them.

## Checks

- `pnpm vitest run test/hook.test.ts test/hook.int.test.ts`: what it picks, and the process with a hub that the test plays. Its trap fails for every file that it
  writes and every program that it starts.
- `pnpm vitest run test/hub-hooks.int.test.ts`: with a real hub, up to the tile.
