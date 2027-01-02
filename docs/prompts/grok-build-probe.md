# Probe: what the Agents window of Grok Build writes (B-205, local, read-only)

Nobody knows yet what the desktop app of Grok Build writes on disk about the agents of
its Agents window. B-024 found Cursor under its old name and no file of Grok Build 1.x.
The proposal of B-205 (`openspec/changes/b-205-grok-build-agents-window/`) waits for
this answer.

This one is a script and no prompt for an agent: an agent that looks around in the data
of the app reads conversations, and a script does the same each time and can be read
first. It is one file, `scripts/probe-grok-build.mjs`, and its first 35 lines say what it
does and what it never does.

## Run it

On the computer where you use Grok Build, with the app open, in any terminal:

```
node scripts/probe-grok-build.mjs
```

It needs Node 22.13 or newer and nothing else. Without a checkout, the one file is
enough: save it anywhere and run `node probe-grok-build.mjs`.

It prints nine lines, one at a time, that say what to do in the app. Press Enter when it
is so, or `s` and Enter when it cannot be done:

1. Leave the Agents window alone for 10 s.
2. Start a local agent in an empty folder, with a prompt that only counts. Enter while it writes.
3. Let it finish. Enter.
4. Ask it to create and delete a file. Enter while it asks for your approval.
5. Approve once. Enter when it has finished.
6. A second agent, in Plan mode, that has to ask you a question. Enter while it asks.
7. Answer. Enter.
8. Two agents at once. Enter while both write.
9. Stop both. Enter.

About ten minutes. Then read the report, in `.m-control/baseline/` of your home folder,
and attach it in the session of the orchestrator.

## What the report holds, and what not

Structure only: the folders of the app, kinds of files, sizes and ages, names of fields,
tables and columns, single words such as a status, and what changed between two steps.
No text of a conversation, no prompt, no title, no command of a hook, no path, no name of
a project, no address, no credential. A name that is no word of the app is `<name#3>`,
an id `<uuid#1>`.

What it cannot know is a word that a project and a field share. So read the report
before you hand it on: it is some hundred lines.

One thing it cannot avoid: a read-only look at a database that the app has open uses the
small file next to it that every reader shares (`-shm`), and holds a read lock for some
milliseconds. It writes no data. B-023 reads the same way.

## What was tried, and what was not

- Tried on Linux with Node 24, against a made-up home of the app with a name, a client, a
  prompt, an address and a token in every place that it opens:
  `test/probe-grok-build.int.test.ts`. Also a locked database, and a file that is none.
- **Not run on Windows.** What only Windows does there: the list of processes
  (one call of Windows PowerShell, some seconds at each step) and `reg.exe query` for
  the keys of a policy and of a link scheme. Each is skipped with a line in the report
  when it fails.
- It has never seen the real app. The names that it expects come from Cursor as it was,
  and from the public documentation of 2026-12.

## What it does not answer

- Whether the app runs a hook of the user on this computer, and what a payload holds:
  only a hook that is installed says that, and the probe installs nothing. It says which
  hook files exist, which events they name, and whether a key of a policy is set.
- Whether a link opens one agent: it says which scheme is registered. Trying one is a
  click.
- What a failed turn leaves: nothing harmless makes one on purpose.
