# Probe: what the Agents window of Grok Build keeps on disk (B-205, local, read-only)

Nobody knows yet what the desktop app of Grok Build (formerly Cursor) keeps on disk about the
agents of its Agents window. The proposal of B-205
(`openspec/changes/b-205-grok-build-agents-window/`) waits for this answer.

It is a script and no prompt for an agent: an agent that looks around in the data of the app
reads conversations. A script does the same each time, and can be read first:
`scripts/probe-grok-build.mjs`.

## Before you run it

1. It only reads. The one file that it writes is its report, in `.m-control/baseline/` of your
   home folder. It installs nothing, starts no other program and uses no network.
2. Run it when no other agent is working. Keep Grok Build open the whole time. Use an empty new
   folder, never a real project.
3. It takes about ten minutes and a few prompts of your plan. It leaves two test agents in the
   list of the app, which you can delete.
4. **If the app already asks before it runs a command, change nothing.** If it does not, the most
   important step would be missing: under Settings > Agents > Approvals & Execution, remember the
   mode that is set there and choose "Allowlist". It is the mode of all your agents, so put it
   back at the end. If your organization has locked the setting, leave it and go on.
5. Do a step, press Enter once. How fast you are does not matter: the script looks every 2 s and
   writes the time of each change. Enter only marks where a step ended.
6. You can stop with Ctrl+C at any time. What was seen until then is in the report. If nothing reacts
   any more, close the window of the terminal.
7. It has never run against the real app. If you see an error, send it and repair nothing.
8. If the computer shows a security warning, stop and tell us.

## Run it

On the computer where you use Grok Build, with the app open, in any terminal:

```
node scripts/probe-grok-build.mjs
```

It needs Node 22.13 or newer and nothing else. Without a checkout, the one file is enough: save it
anywhere and run `node probe-grok-build.mjs`. The first line says whether the agents of the app were
found. If not, and the app is open, do step 1 only: the script then ends by itself, and the report
says what is there. Else there are six steps, one at a time:

1. A new agent writes a story. Wait until it has finished.
2. The same agent runs a harmless command. It asks you: wait 10 seconds, then approve it once.
3. A second new agent, in Plan mode, asks you a question. Wait 10 seconds, then answer.
4. Both write at the same time. Stop the first, let the second finish.
5. The first asks for the command again. Wait 10 seconds, then press Stop and do not approve.
6. You can skip this one with Enter: a minute without network, so that a turn fails. Do it only
   without a VPN, a call or a working agent.

After each Enter the screen says how many changes were seen. Zero in steps 2 to 5 is an answer
too: go on.

## Then

1. If you changed the mode of the app, put it back.
2. Read the report and attach it in the session of the orchestrator.
3. The screen may end with a short list such as `<word#4> = …`. These are words that the script does
   not know, and they are **not** in the report. Send those that are words of the app. Leave
   out a name of a person, a client, a project, a file or a tool of yours. If unsure, leave it out.

## What the report holds

**A word that is not written in the script never gets into the report.** The last thing that
happens to each line is a look at the text of the script itself: a word that is not in there
becomes `<hidden>`. Before that, a field that is not on the list is `<field#1>`, a single word
`<word#1>`, an id `<id#1>`, any other text "text, short", "medium" or "long". The same thing has
the same number everywhere.

So a name can be in the report only when it is also a word of the script, such as "story" or
"probe", and even then only as the name of a field or folder, or as a word of the list of values.

The rows of the agents that it reads hold your conversation. They are in memory for a moment. It
does not open `mcp.json`, skills, plugins, permissions or any file whose name speaks of a
credential.

## What it answers

- Where an agent is stored, and what changes there when it works, asks for an approval, asks a
  question, finishes, is stopped, and is stopped while it asks. With step 6 also: when it fails.
- Whether anything says "the turn is over" while an approval or a question is open.
- Whether two agents at once can be told apart.
- Which known events the hooks file of the user and that of the organization name.
- If the agents are not in the database where we expect them: which files of the app grew in which
  step, and which tables and kinds of keys the databases among them have.

## What it does not answer

- Whether the app runs a hook of yours on this computer. Only a hook that is installed says it.
- Which process is the app, whether a policy is set, and whether a link opens one agent.
- What an agent in the cloud looks like: no step starts one.

## What was tried, and what was not

- On Linux and on the Windows of CI with Node 24, against a made-up home of the app with its database in WAL mode and a name
  of its own in every place that the script opens: `test/probe-grok-build.int.test.ts`.
- By hand on Linux: a database of 12 GB that another process was writing to, Ctrl+C, a double
  Enter, a kill.
- **Never on a managed laptop, in Windows Terminal, or against the real app.** The names that it expects come from what
  others have written about the database of Cursor 3.18 to 3.33.
