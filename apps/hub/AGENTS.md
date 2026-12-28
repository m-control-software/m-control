# apps/hub — Agent Guide

For work in this folder, on top of the root `AGENTS.md`. The hub is the one process of
m-control that runs all day (ADR-0015). What it promises: `openspec/specs/hub/spec.md` for
its life, `openspec/specs/hub-api/spec.md` for its clients. The commands that start and stop
it are in `apps/mctl/src/commands/hub.ts`.

## Where things go

| Folder                   | What it has                                                                         | May import                                |
| ------------------------ | ----------------------------------------------------------------------------------- | ----------------------------------------- |
| `apps/hub/src/domain/`   | Logic without files, network or agents. Not there yet                               | `contracts`                               |
| `apps/hub/src/app/`      | Use cases, such as the health                                                       | the domain, `core`, `contracts`, `agents` |
| `apps/hub/src/adapters/` | HTTP, the local channel, the log: everything with a Node built-in or an npm package | everything but `mctl`                     |

`pnpm boundaries` matches exactly these paths. In `apps/hub/src/x/domain/` it reports nothing.

## Rules

- **Hono is used in `apps/hub/src/adapters/api.ts` and nowhere else.** A route is a row in
  `ROUTES` of the contracts and a handler. What all routes have in common, such as the check
  of the body, stays in that file, so that a handler cannot forget it.
- **Nothing that was sent goes back or into the log:** no value, no name of an unknown
  field, no path, no header. Messages are written by hand. Of an error, only
  `describeFault()` goes into the log: messages quote data.
- **A route that is not public keeps the hub from starting,** until B-114 checks scopes.
- **The lock comes first,** then the record with the process id, then the channel. Whoever
  finds the channel can trust the record. On Linux the socket file is no lock.
- **Everything that a stop does fits into five seconds.** A new part, such as a store, closes
  after the server and before the log says `stopped`. The process ends last, with
  `process.exit`: that frees the names it holds.
- A connection that outlives its request, such as a WebSocket, has to end in `stop` too.
- The two commands of the channel and their fields stay as they are: an older `mctl` has to
  stop a newer hub. New fields may come.
- Start another process with `windowsHide: true`. The hub has no console on Windows, so
  a window would open.

## Building and testing

- `pnpm build` makes one file, `apps/hub/dist/bundle/index.js`. Run it yourself to have the
  hub in the foreground: Ctrl+C stops it.
- `test/hub-commands.int.test.ts` and `test/hub-lock.int.test.ts` run real processes, made from the
  sources, with `apps/hub/test/trial-hub.ts` in place of `index.ts`. `pnpm smoke` runs the bundles.
- In a test, set `M_CONTROL_HUB_PORT=0` and a home of its own. Never use the fixed ports: a hub can
  be running there.
