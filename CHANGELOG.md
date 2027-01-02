# Changelog

All notable changes to m-control will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **`mctl hub hooks install`, `remove` and `status` put the hooks of m-control into the settings of Claude Code, and take them out.** For every profile of the config, or for one with
  `--profile=<label>`. Nothing is installed by itself. `install` adds two hooks to `settings.json`, after a copy next to it, of which it keeps three. Everything else in that file stays as it is, and a file that could not
  be written back exactly is left alone: with comments, a link, a name that is there twice. The copies hold what the file holds, tokens too.
  `install` and `remove` also take out the old hooks of `agent-status`, each of which started a PowerShell. `status` says "blocked by policy" when it sees one on this computer, and `install` then changes nothing. That it sees
  none is no proof. A session that runs takes the hooks over by itself, which was seen on Linux. They need Claude Code 2.1.139 or later. The specs are `agent-hook-settings`, `cli` and `installation`.
- **The hub takes what the hooks of Claude Code say, and `mctl hub hooks try` says how long that takes.** Where a hook runs, it names the kind of a wait that the files of Claude Code leave open, such as a dialog, and a notification can
  make a tile say "probably waits" when the files show nothing. No hook ever takes a wait away that the files show.
  `mctl hub hooks try` runs the program five times as an agent does, and says whether the hub got the event and how many milliseconds it took. Run it with the hub and without one.
  **What a hook sends:** the name of the event, the id of the session and the type of a notification, and nothing else of what the agent hands it: no prompt, no command, no path, no name
  of a tool. Only a hub that has proven itself gets it, and it keeps nothing of it on the disk. The program prints nothing, starts nothing, and ends within a second, whatever happens.
  Its credential can only report an event, comes from the running hub for each event and is in no file. A demo takes no hooks.
  The contract has version 12: `POST /api/hook-event`, with the scope `ingest`. The specs are `agent-hooks`, `hub-api`, `hub`, `agent-sessions`, `claude-sessions`, `cli` and `installation`.
- **An open session has two buttons: "Show the terminal" and "Open the folder",** on Windows. The first one brings the window that the session
  runs in to the front, and is called "Show VS Code" or "Show the Claude app" where it runs there. The second one opens the folder of the session
  in Explorer, in front. Afterwards the page says what Windows says: "is in front" only when that window really has the focus, and otherwise that it stayed behind.
  Of several windows of a program the one comes that you used last, and a tab of Windows Terminal cannot be chosen: the page names the project to look for. It finds no window
  in WSL, over SSH, and for a terminal that Windows opened for another program. Open Windows Terminal first, and start Claude in it.
  **What you should know, above all on a company laptop:** Windows lets only the program that you have just used bring a window to the front, and the hub never is that one. So for
  each tap the hub starts a hidden Windows PowerShell for about a second, which uses the one documented call that works, the window pattern of UI Automation. The library of
  Microsoft behind that call sends one reserved key (0xB9), **and it does that inside our PowerShell. So what a security product sees is a hidden PowerShell of m-control that sends a key and
  brings the window of another program to the front.** That can look like an attack and raise an alert. No line of m-control sends a key, and that makes no difference to such a product. Nobody has tried it
  with the antivirus of a company. Where a policy restricts PowerShell (Constrained Language Mode), both buttons only say that it did not work.
  Only a browser that is signed in on this computer can do it. It names a session and nothing else: no path, no command and no program. m-control writes the folder
  into no answer, no log and no audit, but Windows can record it: it is on the command line of Explorer. Only a folder on a fixed disk of this computer is opened, never a file. A demo starts
  nothing, and on Linux both buttons say that they are for Windows. The contract has version 11: `POST /api/session-window` and
  `POST /api/session-folder`. The specs are `hub-api`, `hub`, `claude-sessions` and `dashboard`.
- **A tap on a tile opens its session.** In the place of the board you see what the session did since your last prompt, one short line for
  each step, and then its last answer or question, whole and formatted, with every choice of a question and what it means. What waits for you
  is lit and on the screen at once. For a permission the view says where to look, such as "The terminal shows for what.", and lists the calls
  that are open: the log of Claude Code often has the one that waits only after your answer. "Conversation" shows everything that was said, and "Whole window"
  gives a long answer all the room: a screen has 1.6 times as much running text, and one row at the top still names the newest and the oldest wait. It scrolls with a finger, the
  wheel and the keys, and Esc leads back. The view only shows: you answer where the session runs. Not in it: the thinking of the agent,
  what its tools gave, the work of helpers, how long a step took, and how many lines changed.
  **Only a browser that is signed in on this computer gets a conversation,** and only for a session that somebody has opened. The hub reads
  a part of the log for each request and keeps no text, not in its store, its log or the audit, and the page drops it when you close the
  session. `mctl` and a device elsewhere get none. The text is shown as text: no HTML, no link that opens, no picture.
  The contract has version 10: `GET /api/session-conversation`, and a `GET` can have a query that is checked. The demo has a scene for it:
  `mctl hub start --demo=open-session`. The specs are `hub-api`, `hub`, `claude-sessions`, `agent-sessions` and `dashboard`.
- **The lane names every session that waits,** the oldest first, with its time, its status and where it runs. A tap opens it. When more wait
  than there is room for, a line counts the others, and the newest always has a row.
- **Several config folders of Claude Code, each with a word of yours.** Name them in the new section `agents` of
  `~/.m-control/config.json` (`QUICKSTART.md` has an example), and start the hub again. The sessions of every folder are on the board, and a
  tile says the word in the line of the title: "work · Fix the sync", or only "work". `.claude` in your home folder is always read. Once the
  config names folders, `CLAUDE_CONFIG_DIR` does not count for the hub. Whoever has one folder and no such section notices nothing.
  One folder that is missing or hangs changes nothing for the others, and on Windows all of them share the one hidden PowerShell.
  The word is content, like a title: it is on every screen of this computer that is signed in, and never in a log or a message.
  `mctl doctor` checks the section and names an entry by its number, never by its word or its path, because its output gets pasted.
  When the hub cannot use the config it runs all the same, with the one folder of before, and says so on the page, in `mctl hub start` and in
  `mctl hub status`. That is new also for a config without the section that is no valid JSON. The config keeps `configVersion` 1, and
  nobody has to change anything. The contract has version 9: a session has `profile`, and there is a notice `config-not-used`.
  `node scripts/measure-sessions.mjs --profiles` says what three folders cost. The specs are `config`, `claude-sessions`, `agent-sessions`,
  `hub`, `hub-api`, `dashboard` and `cli`.
- **The hub after each logon, on Windows.** `mctl autostart on` turns it on, `off` and `status` do what they say, and it is off until you turn it on. It is one
  entry in the list of startup apps of your account: no administrator rights, no console window, never a demo and never the hub of a checkout. A hub that
  crashes is started again, three times at most, and `mctl hub stop` always wins. An update and a rollback are followed by themselves. `mctl doctor` says when
  the entry was changed, when its program or its Node is gone, and when a policy forbids it. The specs are `autostart`, `cli`, `config` and `installation`.
- **A window that covers one screen, on Windows.** You name the screen in the config, `"window": { "screen": "DEL5678" }`; without a name it takes a Xeneon Edge, and
  `"none"` means no window. It shows the dashboard of the hub, signed in, and a tap on it does not take the keyboard from the window that you type in. It is on its
  screen or nowhere, never on the primary one, comes back after sleep, Win+L, an unplugged cable and a hub that was started again, and says when no hub runs.
  A finger that stays in the corner at the top on the right closes it. The installer compiles it on your computer, and asks once before it downloads the WebView2 SDK of
  Microsoft (9 MB). `scripts/install.ps1 -Window yes` or `-Window no` answers that for a script. Without it the hub at logon works all the same.
  `apps/kiosk/README.md` says how to use it, and `scripts/kiosk-try.ps1` still tries it from a checkout.
- **"Done" and "Failed" for the sessions of Claude Code.** When Claude has finished an answer, the tile says "Done" within one
  to two seconds, until your next prompt. It does not say whether you have read the answer: the hub cannot know that. When a turn ended
  with an error, such as a limit, a full context or an overloaded service, it says "Failed". After Esc or a denied permission it says
  "Idle", as before. A dialog that stops a turn, as when auto mode
  cannot run its check, says "Probably needs an answer" now also when the turn was shorter than a second. After a start of the hub it does
  so when the log has the call that waits, or when the dialog opened within a second after the turn began. Claude Code on Linux writes the call at
  once; a terminal on Windows can write it only after your answer, and there a dialog in a longer turn says "Probably idle" after a start of the
  hub, as before. Your own menu, such as `/config`, almost never says it any more after a turn that has ended: the tile stays as it was. One that
  you open within a second after Esc or after a denied permission does say it, until you close it: the log tells no end of the turn then. A command that runs on in the background, such as a dev server, no longer makes a session
  "Probably working": the answer is there, so the tile says so. For all this the hub looks at the end of the log of a chat, only while no
  turn runs. It takes the kind and the time of the last message and how it stopped, and no text: nothing of what was said is on a screen, in a
  message or in its log. When a log cannot be read, the session is shown from its session file, as before, and the log of the hub says so
  with a process id and one word. `node scripts/measure-sessions.mjs --logs` says how far the last messages of your logs are from their
  ends, in numbers. The specs are `claude-sessions` and `hub`.
- **The alert limit and the takeover limit are settings that all screens share.** Settings has a fourth section, Alerts, which opens
  first: each limit has a minus and a plus, in steps of 5 minutes, up to 120. They set the scale of the bar of every session that waits:
  its mark is at the alert limit, and it is full at the takeover limit. No alert comes yet, and the section says so. A change is on every
  other screen at once, without a reload, and is kept over a restart of the hub; a demo hub keeps its own. The alert limit stays below the
  takeover limit: the hub refuses what would change that. While the hub does not answer, the limits cannot be changed. A browser may change
  them, and the command line may not. The audit says who changed which limit and when, and not to what. The contract has version 8: the
  settings are in the snapshot and a topic of the stream, and `POST /api/settings` changes them. An older hub goes on with the store. The
  specs are `hub-api`, `hub` and `dashboard`.
- **The sessions of Claude Code on the dashboard.** A real hub reads them by itself, once a second: in a terminal, in VS Code
  and in the desktop app. A tile says the folder, the name that you gave the session, and whether it works, waits for a permission
  or an answer, or is idle. A change shows within about two seconds, an ended session stays for five minutes, and no other computer
  gets any of it. The hub reads only the files that Claude Code keeps for the sessions that run, field by field, never a `.key`
  file, and changes nothing. Nothing of a session is in its log. Whether a file belongs to the process that has its PID now is
  told by the start time of that process. On Windows one hidden Windows PowerShell answers that. It starts with the first session,
  ends with the hub, and `M_CONTROL_START_TIMES=off` turns it off. Without a start time a tile says "Probably …". After a start of the
  hub on Windows, the sessions that run already can take up to 10 seconds to show, because that PowerShell starts first. A session that
  only ever said "Starting" goes at once when it ends, without "Ended". One whose file can never be read says "Status unknown" until its
  process ends, and the log of the hub has its process id. The page says "No sessions" where it said that no agent can be
  read yet. `CLAUDE_CONFIG_DIR` names another config folder. The specs are `claude-sessions`, `agent-sessions`, `hub` and `dashboard`.
- **`pnpm leaks`, a step of `pnpm verify`:** no file has a path with the folder of a user, a mail address or a token in it. And
  `scripts/record-claude-sessions.mjs`, which records what Claude Code writes about its sessions, for the tests of its reader. A
  guide on the screen leads through it, and nothing personal and nothing about another session gets into the recording.
- **`pnpm commits`, a step of `pnpm verify`:** no commit has a mail address of a person in it, as its author, as its committer or
  in its message. `git config core.hooksPath .githooks` turns on a hook that checks it before each push.
- **The settings of the dashboard have the sections Appearance, Keyboard and About.** Appearance has six themes, six fonts and
  reduced motion, next to the brightness. A choice applies at once, to this browser only and to all its windows, and from the
  first frame of a page that is loaded. A font shows when all its files are there: while the hub does not answer, the page keeps
  the one that it has. A page that was loaded without some files of its font gets them by itself when the hub answers. Keyboard
  lists the keys that work, and `?` opens that list from everywhere. About has the version of the page, since when this browser is signed in and as which device, and the licences. Each choice has a line around it, which High
  contrast needs. Esc, "Close" and the back button lead back to where you were, and the keyboard focus goes with them. In a low
  window the page of a section scrolls, by keyboard too: right leads into it, up and down scroll it. The spec is `dashboard`.

- **A tile for each session on the dashboard**, so far for the made-up ones of a demo hub, because no agent is read yet. It says
  the project, the title, the status and for how long, and with up to 8 sessions also the agent, the branch, where to answer and
  how old the reading is. A session that waits for you is lit and has a bar that fills until 30 minutes. The lane counts them; when
  nothing waits, it names every session that cannot say if it does. While the hub does not answer no tile is lit: each says "No
  reading", what it was last, and since when the hub is silent, or its own time when it was not read for longer.
  A small window gets fewer tiles in a row, then smaller ones, and then the board scrolls; a status and a time are never cut. A name that is cut is shown in full under the mouse and with the keyboard. A tap on a tile does
  nothing yet. For who works on the page: `#/kitchen-sink` shows every tile, the lane and whole pages in every state, and
  `pnpm look` checks it in every font, so it needs `pnpm build` first. The spec is `dashboard`.

- **The rules for the status of a session, in `packages/agents`.** Nothing of it is on a screen yet: B-109 brings the first real
  session. Facts are kept apart, and one table makes the status from them: whether the process is there, whether a turn runs, which
  requests are open, whether a result is unread, and how old the last good reading is. A wait is never hidden, what a source cannot
  say is `unknown` or not verified, and only a process that is gone, or the word of the source, ends a session. Every source is read by
  itself with its own time limit, so one that hangs or breaks leaves the sessions of the others alone. "Done, not
  read" appears only when a source says that the agent finished, so until B-203 a finished turn is "Idle". `pnpm mutation` runs a
  second time, for this package. The spec is `agent-sessions`.

- **A browser can be signed out: `mctl hub devices`.** It lists who is signed in, when each was added and last here, and how
  many pages it has open now. `mctl hub devices remove <id>` signs one out, or several at a time: its pages say so at once, its
  credential works no more, also after a restart or a rollback, and every other page counts one device less. All ids are
  looked up first, and nothing is removed when one of them is wrong. The command line itself cannot be removed. When the list
  of devices cannot be written, as on a full disk, the browser is out all the same, `mctl` says so and exits with 1, and the hub
  tries again every minute. The page of a browser says under Settings → About which device it is, such as "as 3f9a1c2e". With `--demo` it is about the
  demo hub. A browser that was signed in before this version has "not known" for when it was last here, until it is back. A copy of
  `devices.json` from before a removal that is put back brings the browser back. New on the stream is `gone` for the topic `devices`:
  the contract has version 7. The specs are `hub`, `hub-api`, `cli` and `dashboard`.

- **A demo hub with made-up sessions**: `mctl hub start --demo`, and `--demo` for `stop`, `status` and `open`. It runs next
  to the real hub, with the folder `demo` in the state folder and the port 29642, 29643 for a checkout, or
  `M_CONTROL_DEMO_PORT`. Each of the two refuses to start on the state of the other. Its page says DEMO below the
  version, or next to it where there is room, and has a frame around the screen, in every layout and all the time, and every
  command that it names is one of the demo. It says that its sessions are made up, and its tab and its installed app are called "m-control demo".
  `mctl hub status` says in one line when a demo runs too. It has six scenes (`--demo=twenty`, `every-status`, `long-names`, …),
  the same in every run; in `day`, which is shown without a name, something changes every five seconds. A test sets the board to one frame at
  one time, with `showDemo()` of core. The trial of a version makes every frame. New in the first message of the stream is `demo`: the contract has version 6. The specs are `hub`, `hub-api`,
  `cli` and `dashboard`.

- **The dashboard follows its hub, and says when it is gone.** A page that is open shows what the hub knows as it changes,
  so far the sessions of a demo and, without a session, how many devices. When the hub stops, the page says within two seconds that it does not answer, when it
  hangs within ten, and since when; it goes on by itself, without a reload and without a new code. It asks again at the moment
  when its tab is shown or the machine wakes up, so it never looks calm with old data. After an update of the hub the page loads itself
  again, once. What was wrong at the start of the hub, a damaged store or list of devices, is a row in the lane that opens over
  the board, until it is closed. Tabs that open at the same time are one device, and a hub that answers late still signs the browser
  in. A new field in the first message of the stream says when the hub was started: the contract has version 5. The specs are
  `dashboard` and `hub-api`.

- **The dashboard has its frame, and can be installed as an app.** The page chooses one of three layouts by its window: the
  strip for the Xeneon and for a low window, the desktop, or the ultrawide. Each has the lane, the place of the board, the
  logo, the version, the time and the way to the settings; the desktop and the ultrawide have a bar with a tab for each
  place, so far "Agents" alone. No text gets smaller than 14 px. Under Settings, Appearance, a screen is as bright as the
  system, dark or light: at once, in every window of that browser, and from the first frame after a reload. Every place has
  an address after `#`, and a one-time code that comes into an open page is taken out of the address and used. Chrome and
  Edge can install the page, without a service worker. Until an agent can be read, the board says so. New in the page:
  `@angular/router`. The specs are `dashboard` and `hub-api`.

- **The dashboard has its first page, and `mctl hub open` opens it.** The hub serves the page at `/`, from memory and
  under a content policy that allows nothing inline. `mctl hub open` leads the default browser there with a one-time code
  and signs it in; the code is on no command line and in no output. A browser that is signed in spends no code, so opening
  the page every day adds no device. So far the page has the logo, the version of the hub (with `-dev` in a checkout), and
  says whether the browser is signed in, or what to do. `--no-browser` only prints the file that leads there, and
  `--at=<address>` leads to a dev server on this machine. An installed version brings its own page, and the installer
  tries it before the switch. The app is `apps/dashboard`, in Angular (ADR-0017). The specs are `dashboard`, `hub-api`,
  `hub`, `cli` and `installation`.

- **The logo of m-control is in the repository.** It and the name are not under the licence of the code: see
  "License" in `README.md`.

- **The hub has a store**, the file `hub.db` in its state folder, and keeps a record there of every device that is added. A
  newer version changes its layout in one step, after a copy in `backups/`. When that fails, the store is as it was, and the
  message says why and how to go back. After a rollback the older hub goes on with the store of the newer one, as long as
  that one only added to it; otherwise it does not start and says what to do. A damaged store is kept under another name,
  and the hub starts with an empty one. `mctl hub start`, and so the installer and `mctl rollback`, now say when the store
  or the list of devices was damaged, or that list could not be opened. A dashboard gets the same as `notices` in the
  first message of the stream. The contract has version 4. While another program locks `hub.db`, or the disk is full, the hub does not start.

- **An action of the hub runs once, however often its request comes.** A client makes an `idempotencyKey` for each intent
  and sends it again when it repeats the request: it gets the first answer, also when that was an error, and also after a
  restart. The same key with another body is refused. When the hub ended while the action ran, the answer is
  `OUTCOME_UNKNOWN`, and it does not run again. A key belongs to one device and is kept for 24 hours. Every action that ran
  is in the audit once, with the device that sent it and nothing of its body. No action exists yet.

- **The event stream of the hub**, a WebSocket at `/api/stream`. A client sends its credential and its last cursor in
  the first message, and gets what it has missed, or a snapshot when the hub is not sure: after a restart, for a cursor
  that is too old, for one of another device, and when something that was missed may not be seen any more. The hub decides what each device sees. Nothing about a `local-only`
  session leaves this machine, not even that there is one, and a session whose sensitivity nobody set is `local-only`.
  A browser that signs in shows up on every screen that is signed in. The page only asks it who its browser is so far: it
  follows the stream with B-123, and the first sessions come with B-109. One new package, `ws`. The contract has version 3.

- **Who may do what in the hub.** Every request has to name the hub by its own address and may not come from a
  page of another origin. Every route but the health and the sign-in needs the credential of a device, in
  `Authorization: Bearer`, and that device needs the scope of the route. `mctl` gets its credential over the local
  channel, without the right to approve or to control. A browser gets a one-time code there and trades it at
  `POST /api/sign-in`. The hub remembers devices in `devices.json` in its state folder, without their credentials,
  and keeps them over an update and a rollback. `mctl hub status` says when that file was damaged, or could not be opened.
  The first that uses this is the dashboard, with `mctl hub open`. The contract has version 2.

- **The hub of a checkout, and `mctl hub start`, `stop` and `status`.** The hub is the process that will
  run all day (ADR-0015). Without a sign-in it answers only its health, on `127.0.0.1`, with a port and a state
  folder of its own for a checkout: 29641 and `~/.m-control/state-dev`. `start` returns when it answers.
  `stop` lets running requests end, and ends a hub that hangs, or that nobody can reach, by force after 10 seconds. The log is
  `logs/hub.log` in the state folder. `M_CONTROL_HUB_PORT` changes the port. The specs are `openspec/specs/hub/spec.md`, `cli` and `hub-api`.

- **An installed version has a hub**, with the port 29640 and the state folder `~/.m-control/state`. The
  installer tries it before the switch, and a hub that fails there leaves everything as it was. One that
  passes and fails when it is started after the switch leaves the new version current; the message says why,
  and how to try again or go back. After an update and after `mctl rollback`, a hub that ran is replaced by the one of that version, also when it
  hung: then the installer waits about 15 seconds. When none ran, none is started. A rollback to v0.4.0,
  which has no hub, stops the one that runs. The installer of v0.4.0 does not: run `mctl hub stop` before it.
  Known: a program that reads the output of Windows PowerShell 5.1, or of a pipeline in PowerShell 7, waits
  until the hub ends when it has started one there. A person at a terminal does not.

- **`packages/contracts/schemas/openapi.json`**: the routes of the hub as OpenAPI 3.1, written by
  `pnpm contracts`.

- **`packages/contracts`**: what the hub and its clients will send each other, as zod schemas, types
  and a JSON Schema file: a session, the messages of the event stream, devices and scopes, actions,
  errors and one version number. `pnpm contracts` writes the file. The spec is `openspec/specs/hub-api/spec.md`.

- **`packages/tokens`**: the approved dashboard design as data, and the CSS made from it.
  The page of the dashboard is the first that uses it. `pnpm verify` has two new steps for it, `raw-values` and `look`. The
  second one needs Google Chrome, and is skipped where there is none.

### Changed

- **The code is under the PolyForm Shield License 1.0.0, no longer under MIT.** Reading, using, also at work, changing and passing
  on stay allowed; a competing product is not. What was published before, v0.4.0 included, stays under MIT. ADR-0019 says why,
  and "License" in `README.md` what it means for the fonts, the logo and code of others.

- **m-control needs Node.js 24.15 or newer**; before, any 24 was enough. The hub keeps its data with `node:sqlite`, which
  is experimental in older ones. **What to do:** when `node --version` shows an older one, install the newest Node.js 24. The
  installers check it before they change anything.

- **A request for a WebSocket that the hub refuses is closed at once,** with a status. Before, the connection stayed open
  until the client hung up. At the path of a route it is refused too, with 400; before, the route answered it.

- **Python tools need Python 3.11 or newer**; before, it was 3.10, which gets no more security fixes.
  `logi-options` and `hello-python` no longer start on an older one. `mctl run` then says which Python it is and
  what to do, in place of "This looks like a bug", and `mctl doctor` shows the version and fails on one that is
  too old. With several installed, name one under `runtimes.python` in the config.
  For scripts: the `error` with the code `TOOL_CRASH` has `recoverable` true in this one case.

- **The clock of the dashboard has 24 hours in every language of the browser,** as "Since 14:29" has when the hub does not
  answer. Before, an English browser showed "2:29 PM" next to it. The spec is `dashboard`.

### Fixed

- **A hub that crashes soon after `mctl hub stop` and `mctl hub start` comes back.** What the autostart runs looks at the hub every few seconds. When all three
  happened between two looks, it took the crash for the stop, and there was no hub until the next logon. Now it compares when the hub was stopped with when the
  one that crashed was started. `mctl hub stop` still wins, also in the pause before a start. An unclear answer of the hub right before a start no longer costs
  one of the three tries.
- **One file that hangs no longer hides every session of Claude Code, and no longer holds up the stop of the hub.** A file that does not
  answer within a second, as when a disk or a scanner hangs, costs its own session: the tile says "No reading" after some seconds, and
  the others go on. When two hang, nothing more is opened until one of them answers. `mctl hub stop` ends such a hub within the five seconds
  that a stop has; before, it was ended by force after ten.
- **The hub says when it does not read the folder of `CLAUDE_CONFIG_DIR`.** Once the config names folders, that variable does not count, and
  the sessions in a folder that is in no entry are not shown, also when one waits. `mctl hub start` and `mctl hub status` say so now, without
  the path. The page does not say it.
- **A session that changes all the time costs less.** When nothing was written to its log, the hub looked through all folders for a newer
  one for five seconds after every change. Now it does so at most 12 times a minute for each session, and always for a dialog that has just opened.
- **The keyboard on the dashboard.** The ring of the focus is whole on every control: it was cut in the list of the settings, on the
  tiles at the edge of the screen, and in the lane and the notices when they scroll. On a tile it is inside of the tile now. With an
  open notice the arrow keys stay in it, and no longer lead to "Settings". When the window changes between strip and bar, "Settings"
  keeps the focus. In a small window, right leads from the list of the settings into the page. And the names that a
  tile shows in full are beside it when they have no room above or below, and no longer over its time. The spec is `dashboard`.

- **No command without `--demo` touches a demo,** also with `M_CONTROL_STATE_DIR` on the folder of one: `mctl hub stop`,
  `status`, `open` and `devices` refuse it as `start` does and say what to do, and an install leaves such a demo alone also when it
  hangs. `mctl hub status --demo` names no command that would do nothing when a hub that is no demo is in its place, and a demo that does
  not start is called one.

- **Every credential in `devices.json` can be removed.** An entry that somebody has written there, that calls itself the command
  line and has a digest, was listed as the command line and refused. Now `mctl hub devices` tells the two apart. Two entries
  with one id are removed together, with the whole id, and the list says so before. An entry with the id of the command line takes
  no stream of that one with it. The command line itself still
  cannot be removed. "Last here" shows the right day also around midnight, and a removal that the hub refuses is told with
  its reason. The specs are `hub` and `cli`.

- **`mctl doctor` says when a runtime did not answer in time.** Before, a PowerShell that needed more than 10 seconds to start was
  "not found on PATH. Install it". Now it is a warning that says to run `mctl doctor` again and what to look at when that does not
  help, for every runtime. The exit code is 0 then, and the last line says that one check got no answer. The spec is `cli`.

- **A hub that a command leaves alone keeps all of its files.** `mctl hub stop --demo`, where the folder `demo` leads to a real
  hub, deleted the `open.html` of that hub before it said "It was left alone". `start` did the same where a demo had lost its mark.

- **How to reach a demo when `M_CONTROL_STATE_DIR` names its folder:** set it as it was when that demo was started. "The folder
  above", as the message said before, is another one when the variable names a link.

- **`mctl` believes only its own hub.** While no hub ran, another user of the computer could take its names and play
  the hub: `mctl hub status` and `start` reported that program as the hub, and `mctl hub stop` ended a process that
  it named. Now the hub writes a random proof into `hub.json`, which only you can read, and sends it with every
  answer. For any other answer, the three commands say that a program has the place of your hub and what to do, and
  end nothing. No hub of yours can start while that program runs. `mctl hub stop` ends by force only the process
  of that record, and on Linux only the one that has the lock.
  Known, on Windows: a program that says nothing can still look like a hub that hangs when the last hub was killed.
  `mctl hub stop`, an install or a rollback can then end the process that has got the id of that hub.
  **Migration:** none for an installed version. A hub that an older checkout has started is not believed either:
  run `mctl hub stop` there first, or end the process that the message names.

- **A very large damaged store of the hub is set aside at the first start.** Before, a start that needed more than 5 seconds
  to read it ended and blamed another program that did not exist. `mctl hub start` still waits for 15 seconds at most.
- **A version without its whole page is not installed any more.** The trial of the installer looked only at the files that
  the page itself names, so a version without its fonts, its notices or the icons of the app passed. Now the build writes
  down which files the page has, and one that is missing, changed or added ends the trial with a message that names it and
  says what to do. Before, a version without any page said only "ENOENT". A hub also no longer serves a page with a link in
  it, or with a file below `api/`: it runs without a page then. The installer repairs a version with a file too many, too.
  The specs are `hub` and `installation`.
- **`mctl` no longer calls a hub silent when it was `mctl` that stood still.** On a very busy machine, "A hub runs, but it
  does not answer" could come although the answer was there, and "it cannot be reached" for a hub that had just started.
  `mctl` now listens for another quarter of a second, and looks once more, before it says either.
- **Closed notices of the dashboard after the storage of the browser was emptied.** When another tab empties it, an open page
  shows them again at once, as after a reload. Before, it did so only after its next connection to the hub.
- **An installer that waited for ever.** When the new `mctl` starts but never answers, the installer gives
  up after 30 seconds, says so, and the version in use stays.

---

## [0.4.0] - 2026-12-27

### Added

- **`RunnerOptions.onDiagnostic` in `@m-control/core`**: an optional callback,
  set per run, that receives the runner's own warnings and the tool's stderr
  as typed `RunnerDiagnostic` values instead of having them written to
  `process.stderr`. Additive: without it nothing changes, and `mctl` does not
  use it.

- **`stream-deck` reports content hashes of the build** (0.2.0): `buildHash`
  for all of it and `pageHashes` per page id, with `check=true` and on install.
  A changed title, icon, path or script key now shows up even when the counts
  stay the same. Compare them on one machine only. The machine baseline prompt
  records them.

- **`stream-deck` says which plugins and commands are missing** (0.4.0), with
  `check=true` and on install. A key whose plugin was not installed was dead
  without a word. It warns with the plugin and the packs and keys that need it,
  also when a pack does not list it in `requires.plugins`. Names in `requires.bin`
  are looked up in `PATH`. The result has two new fields, `missingPlugins` and
  `missingBin`. Nothing is refused, and the hashes of the build do not change.

- **`mctl rollback`, `mctl --version`, and an "Installation" section in `mctl doctor`.**
  They go back to the version installed before, and show which copy of m-control
  answers.

- **The contracts are written down as specs** in `openspec/specs/`, with OpenSpec: the
  manifest, the protocol, the config, discovery, the CLI and the installation.
  `pnpm openspec` runs its commands.

- **`pnpm verify` has three new steps:** `boundaries` (who may import whom), `specs`
  (every spec is valid) and `smoke-install` (an install works without the checkout, and
  a rollback goes back).

### Changed

- **The installed `mctl` no longer uses the checkout** (ADR-0016). An install is a
  copy of one commit, tools included, in `~/.m-control/app/<version>-<commit>/`.
  Switching a branch, or an agent editing a file, changes nothing in it. The paths
  `~/.m-control/mctl.js`, `mctl.cmd` and `mm.cmd` stay. The two newest versions are kept.
  - The tools next to the running `mctl` always come first, then those of
    `paths.toolsRoots`. Before, only one of the two was used. `M_CONTROL_TOOLS_ROOT`
    still replaces both. `mctl init` registers no tools root any more.
  - The installers refuse uncommitted changes in what they install, and take checkouts
    of m-control out of `paths.toolsRoots`. Other entries stay. One install or rollback
    runs at a time.
  - `chrome-bridge` (0.2.0) and the Claude hooks of `agent-status` (0.6.0) start through
    `~/.m-control/app/launch.js`, and Chrome loads the extension from
    `~/.m-control/chrome-bridge/extension`. The result of `chrome-bridge` has
    `extensionChanged`, and no `mctlCurrent`; that of `setup=claude-hooks` has `command`,
    and no `hookScript`.
  - `-InstallPath` and `M_CONTROL_INSTALL_PATH` are gone.

  **Migration:** run the installer. From now on a `git pull` alone updates nothing: run it
  again after each. If you use them, also once: `mctl run chrome-bridge action=install`,
  then "Load unpacked" with the folder it names; and `mctl run agent-status
  setup=claude-hooks`. The first install of this kind has nothing to roll back to; to go
  back from it, check out the older commit and run its installer.

- **m-control now needs Node.js 24 LTS or newer** (was 20; 22 was recommended).
  `.nvmrc`, `engines` and CI are on 24. **What to do:** install Node 24, check that
  `node --version` shows it, then pull and run the installer again. With an older
  Node, `pnpm install` refuses to run. Both installers now check the version first
  and stop, before they change anything, with the version they need and the one
  they found. They never install or switch Node.

- **The repo is on pnpm 12 instead of Yarn 1** (D-03). Every `yarn <script>` is now
  `pnpm <script>`, with the same names and arguments. The packages stay at the
  versions they had. New: a package can import only what is declared, dependencies
  run no install scripts, and a version must be public for 7 days before it is
  installed. **What to do:** run `npx get-pnpm` in the checkout if you have no
  pnpm 10 or newer, open a new terminal, run `pnpm pm clean` once to remove what
  Yarn installed, then the installer. Both installers now stop, before they change
  anything, when `pnpm` is missing or does not switch to the version pinned in
  `package.json`. They never install pnpm.

- **`pnpm verify` runs the tests as two steps**, `test-unit` and `test-integration`,
  in place of `test`. `--from=test` and `--only=test` are gone. `pnpm test` still runs
  everything; `pnpm test:unit` and `pnpm test:integration` run one half. A test that
  starts a process or opens a port is now named `*.int.test.ts`, also in the tools that
  `pnpm new:tool` makes, and a unit test that does either fails.

- **`pnpm mutation` checks the unit tests of core** with StrykerJS: it changes the code
  in some 500 places, and fails when too few of the changes are noticed. It takes about
  a minute, in a throwaway home folder, and runs for a pull request that changes core.
  It is not part of `pnpm verify`.

- **`pnpm lint` runs on ESLint 10** with `eslint.config.mjs`; ESLint 8 is past end
  of life. The seven rules it newly recommends are on. Where the default options of
  an older rule differ, the config keeps the old ones.

- **TypeScript is 6.0**, pinned below 6.1 until typescript-eslint and Angular
  support a newer one. The compiled output does not change. `tsc` now resolves
  modules the way Node does (`module: node20`).

- **`agent-status` shows the real status of Claude Code sessions, without hooks**
  (tool version 0.5.0). It reads `~/.claude/sessions/<pid>.json`: open sessions in
  the terminal, VS Code and the desktop app are always listed, with the wait reason;
  every other log is closed. A finished turn is now `idle`, not `awaiting-input`,
  and a status it does not know is `unknown`. On Windows the process start time is
  compared too, so a reused process ID is not taken for a session. New fields on
  agents: `live`, `waitingFor`, `entrypoint`, `statusSince`, `lastTurn`; new count in
  `summary`: `unknown`, which now sorts before `idle`. Without that folder the
  statuses do not change. `setup=claude-hooks` warns when it finds a managed policy
  that may block user hooks.

- **Consumers of the runner in `@m-control/core` see three differences.**
  No type, event or exit code changed, and `mctl run` prints the same for a tool
  that follows the protocol. The rules are in
  `docs/architecture/execution-model.md`, "Runner Interface".
  - Leaving the event stream (`break`, `return`, a throw) now stops the tool and
    its children. Before, the tool ran on.
  - A guardrail that stops a tool after its `result` or `error` no longer adds a
    `RUNNER_*` error; it is a warning in the diagnostics. For such a tool
    `mctl run` now returns `0` or `1` instead of `2`.
  - The `log` event about a failing `onDiagnostic` callback comes after the first
    event of the tool and before the outcome. A failure after the outcome is not
    reported.

- **Tool Protocol v1 now says that a tool sends exactly one outcome**, a `result`
  or an `error`, as its last event. The old text allowed several results, with
  the last one winning; interim values now go into `log` events. No tool in this
  repo sends more than one. Nothing enforces it at run time, but because a
  guardrail after the first outcome only warns, a tool in another root that sends
  interim results and is then cut off looks finished. **Migration:** send them as
  `log` events, with the value in `data`.

### Fixed

- **The format hook reads a payload that starts with a BOM**, as Cursor on Windows can
  send it. A payload it cannot read is now reported on stderr, without quoting it.
- **A `manifest.json` with a byte order mark is read like one without it.** `mctl`
  skipped such a tool and called the file invalid JSON; Windows PowerShell 5.1 writes
  the mark with `Set-Content -Encoding UTF8`. Tools made from the Python template
  accept it too. A Python tool made earlier that reads its own manifest needs
  `encoding="utf-8-sig"` for that.
- **A tool can no longer end or hold up the process that runs it.** One that
  exits without reading a large input ended `mctl` with an uncaught `EPIPE`; one
  that left a child holding its output open made the run last as long as the
  child, and added a `RUNNER_TIMEOUT` to its `result`. A run now also ends in
  time when a guardrail could not stop everything.
- **A guardrail no longer hides a crash.** When what was left of a tool's output
  went over `maxEvents` or `maxOutputBytes` after the tool had exited by itself,
  its exit code was ignored. If the runner already knew of the exit, the exit code
  now counts: `TOOL_CRASH` follows the tool's own outcome and `mctl run` returns
  `2`, where it returned `0` or `1`. A tool that the guardrail had to stop is still
  not a crash.
- **Non-ASCII text in tool events is no longer damaged** when a character is
  split between two reads of stdout.
- **An `onDiagnostic` callback cannot end the process** by rejecting with a
  promise from another realm or by throwing a value that has no text form.
- **The Stream Deck Snipping Tool key no longer breaks after a Store update**
  (`stream-deck` 0.3.0). It stored the package folder, which has the version in
  its name. An `appx` block in a spec can now name the app's execution alias
  (`"alias": "SnippingTool.exe"`), and the key stores that path instead; it keeps
  `is_bundle` and `bundle_id`. If the alias is switched off in Windows, the
  versioned path stays and the tool logs a warning. Specs without `alias` do not
  change. The hash of the page with this key, and `buildHash`, change once with
  this version.
- **The installers no longer register the same tools folder twice.** They
  compared paths as text, so `c:/x/tools/` in the config and `C:\x\tools` from
  `install.ps1` became two roots, and every command warned about duplicate
  tools. They register no folder at all any more (see "Changed"), and `mctl`
  counts one directory in two spellings once (ignoring case on Windows), so a
  config that already holds both needs no edit.
- **`install.ps1` no longer breaks the config under Windows PowerShell 5.1.**
  It saved the file with a byte order mark, which `mctl` rejected as invalid
  JSON, and damaged non-ASCII text. Both installers now use
  `scripts/unregister-checkouts.mjs`, which reads a file with or without the
  mark, never writes one, and stops the install, without changing the file or
  printing its content, when the config is not usable. `null` for `paths` or
  `paths.toolsRoots` counts as not set.
- **An error about the config no longer shows what is in it.** For invalid JSON,
  `mctl run`, `list` and `doctor` printed the text around the error, which can be
  a token. They now name the file, say how to fix it and, when Node reports it,
  give the line and column. A wrong `configVersion` is shown only if it is a
  number.
- **`timeouts` in the user config work in a folder with a project config.** The
  whole section was dropped there. Both are now merged: `default` and each entry
  of `tools` on its own, the project winning.
- **A config that starts with a byte order mark loads**, as Windows PowerShell
  5.1 and some editors save it.
- **A `paths.toolsRoots` that is not a list of strings is a clear error.** A plain
  string was read letter by letter, so `"/ab"` made `mctl` scan the disk from `/`.
  The error names the file, the key and the type found, never the value. `null`
  still counts as not set. A `paths` that is not an object is refused in the same
  way. `mctl run` stops on both even when `M_CONTROL_TOOLS_ROOT` is set and the
  roots in the config would not be used.
- **An unusable project timeout no longer hides the user's.** `null`, `0`, a
  negative number or anything that is not a number in the project's `timeouts`
  now counts as not set when the two configs are merged, for `default`, for each
  tool and for the whole section.
- **`chrome-bridge` and `yt-download` no longer print a config value of the wrong
  type**, which can be a token in the wrong place. The error names the key and the
  type. `chrome-bridge` now checks `mctlPath` before the platform, so this error
  comes first on Linux and macOS too.
- **`stream-deck` picks the same device in every run** (0.3.1). With several
  known devices and no profile of its own yet, it could take another one, and so
  change every hash. It now takes the first by profile name. Its own device and
  `deviceModel` still come first.
- **`stream-deck` warns when it cannot look up a Store package** (0.3.1). The key
  lost its bundle id without a word. A failure that hits several apps, such as
  a PowerShell without `Get-AppxPackage`, is one warning.
- **`agent-status` no longer prints a config value of the wrong type** (0.5.1),
  which can be a token in the wrong place. When `claudeProjectsDir`,
  `codexSessionsDir` or `cursorIdeDir` is not a string, its own source now fails
  with the name of the key and the type; the others still report.
- **`stream-deck` no longer prints a config value of the wrong type, or parts of a
  malformed request** (0.4.0). Either can be a token. A config key that is not a
  string (for `packDirs`: a string or an array of strings) now stops the run with
  `CONFIG_INVALID`, the name of the key and the type. A number or a one-entry array
  that was taken as text before is refused too.
- **A `runtimes` entry that is not a string is a clear error.** `mctl run` printed
  the value, which can be a token. It now names the key, the type and the repair,
  and starts nothing. Only the entry for the tool's own runtime counts. `mctl
  doctor` reports it and finishes its other checks. `null` counts as not set.
- **A timeout above 2^31-1 ms (about 24.8 days) no longer stops the tool at once.**
  A Node.js timer cannot hold it and made it 1 ms. The runner now uses 2^31-1.
- **`pnpm format` works on Windows.** cmd.exe does not understand the single quotes
  in two scripts. It now formats the tests of the workspaces too, and `pnpm lint`
  checks them. It also formats `.claude/hooks`, which only `pnpm lint` reached.
- **`agent-status` no longer prints a token** (0.5.2). A `cursorApiKey` or
  `githubToken` with a line break inside ended up in a `log` event and in the
  `result`, because `fetch` quotes the header it refuses. The token is now checked
  before the request, and its own source fails with the name of the key; the others
  still report. **What to do** if you saw "is an invalid header value" in the output
  before: replace that token. Further:
  - A failed request is described in the tool's own words, never in those of
    `fetch`. They also say more: `the request failed (ENOTFOUND)` instead of
    `fetch failed`. A refused search names the entry of `githubOwners` by position.
  - Text that is not valid JSON is no longer quoted, for the request and for
    `~/.claude/settings.json` with `setup=claude-hooks`.
  - `cursorApiKey`, `githubToken` and `githubOwners` of the wrong type fail their
    source with the key and the type, and nothing is sent. `null` and `""` still
    count as not set, and so does a token of only whitespace.
  - "Fix it in …" names the user's config and the project's.
- **`agent-status` no longer times out at once with a very large
  `providerTimeoutSeconds`** (0.5.2). Above about 2.1 million it became 1 ms. A huge
  `maxAgeHours` or `activeSeconds` no longer hides Cursor chats either.
- **An empty command in `runtimes` is a clear error.** `mctl doctor` ended in a stack
  trace on it and skipped its other checks. It now reports it as [FAIL], and `mctl
  run` stops with the same message.
- **A `runtimes` that is not an object is a clear error**, in the user's config and
  in the project's. A string, a list, a number or a boolean was ignored without a
  word, and `mctl doctor` said "config valid". Now `mctl run` stops for every tool
  and `mctl doctor` reports it, by type. `mctl list` warns and leaves out that config,
  as for any other error in it. `null` still counts as not set.
- **`agent-status` no longer takes a broken answer for "nothing waiting"** (0.6.1).
  - When Cursor or GitHub answers with something other than the promised list, that
    source is failed. An odd name or title costs only itself: the entry gets a general
    title. Before, one could end the run, and the other sources were lost.
  - `maxAgeHours` has to be a number above 0. An empty, negative or unreadable value is
    now a `BAD_INPUT` error; it was a window of nothing, or silently 24.
  - `setup=claude-hooks` says when `settings.json` cannot be read. It said "not valid
    JSON".
- **After a config error, `mctl doctor` no longer reports keys as missing** that may be
  set. It says that the required keys were not checked, and that the tools roots from the
  config are not included. `mctl list` says the same about the roots. A runtime that
  `mctl doctor` does not find is then a warning, because the config may name another
  command for it.
- **A tools root that is a file no longer ends every command in a stack trace.** It is
  skipped with a warning that names it, and `mctl doctor` reports it as a failure.
- **An event with a broken payload no longer ends the run.** A `started`, `log` or `error`
  event whose payload is not an object, such as `null`, is skipped with a warning, and the
  result that follows arrives.
- **`hello-world` and `agent-status` no longer lose the end of a large output** when it is
  read slowly. They exited with 0 all the same. **What to do** in a Node.js tool of your
  own: do not call `process.exit()` after a `result` or an `error`; set
  `process.exitCode`, as the template does.
- **A request that is not valid JSON is no longer quoted** by `hello-world`,
  `yt-download`, `chrome-bridge` and tools made from the templates. It holds the config,
  tokens included. The Python template printed all of it when it could not decode it, which
  on Windows also happened to a valid request with a letter such as "Ł"; it now reads
  UTF-8. **What to do** in a tool made from a template earlier: copy `readRequest`
  (`read_request` in Python) from the template.
- **`hello-python` works on Windows for a request with any letter.** One with "Ł", for
  example, ended in `UNHANDLED_ERROR`, because Python takes a pipe for the code page of
  Windows. It now reads UTF-8.
- **`install.ps1` no longer rewrites the user's PATH.** On a first install it replaced
  every `%VARIABLE%` in it by its value, and saved it as a type that Windows does not
  expand. It now only adds its entry. A PATH that an earlier install changed stays as it
  is.

### Removed

- **`NotImplementedError` and `DiscoveryError` in `@m-control/core`.** Nothing throws them.

---

## [0.3.0] - 2026-12-22

### Added

- **A plan, and roles for working on it.** `docs/ROADMAP.md` (the control
  center: phases, architecture, open decisions) and `BACKLOG.md` (every item
  and its status). `yarn backlog` shows what can start, prints an item, writes
  the prompt for another session and changes a status; the tests check the
  file's format, ids and dependencies. The `orchestrate`, `implement-item` and
  `verify-item` skills give a session its role, and `.claude/agents/verifier.md`
  runs the last one in a fresh context. Prompts for the owner's own machines
  and for market research are in `docs/prompts/`.

- **Actions Ring in `logi-options` packs** (ADR-0013): a profile may carry
  `actionsRing` next to (or instead of) `buttons`: slots `top` … `top-left`
  (or `1`–`8`), each a `shortcut` (with an optional `label`), a `system`
  action (LogiPluginService's own list, read from the installed plugin), `nothing`, or
  `raw`. Per application: Global, any executable (a plugin-less Ring app
  is created), and `builtin: google-chrome`, which needs no Logitech plugin.
  `check=true`, apply, `mode=export` (`ring=false` leaves it out),
  `list`, `presets`, `inspect` and `restore` cover it; the Ring write runs in
  the same transaction and agent restart as the buttons. New optional config
  `logi-options.ringDataDir`.

- **`chrome-bridge` tool** (`tools/artifacts/chrome-bridge/`, ADR-0014): a
  Chrome extension (Manifest V3, pinned id) and a native messaging host. On a
  YouTube or YouTube Music tab, Ctrl+Shift+Y or the toolbar button saves that
  track as an mp3 through `mctl run yt-download format=audio`, with progress
  in a toast on the page, on the badge and in a notification; one job per
  track at a time. The host accepts only allowlisted actions on validated URLs
  and runs mctl with no shell, and a download survives the extension or
  Chrome closing. `mctl run chrome-bridge action=install|uninstall` (with
  `check=true`) registers or removes the host.

- **`yt-download` tool** (`tools/media/yt-download/`): downloads YouTube
  videos (mp4) or audio (mp3 with tags and cover art), single videos or whole
  playlists. yt-dlp and ffmpeg are not vendored and never taken from `PATH`:
  `deps.json` pins each by version and SHA-256 per platform (Windows and Linux,
  x64 and arm64), and `mctl run yt-download action=setup` downloads, verifies
  and atomically installs them into `~/.m-control/deps/`. YouTube's
  JavaScript challenges run on the Node that runs mctl (Node 22+).

- **Copilot and Cursor get the same setup as Claude Code.**
  `.github/workflows/copilot-setup-steps.yml` prepares the Copilot cloud
  agent's environment with CI's toolchain pins; `.cursor/hooks.json` runs the
  shared format-on-edit script after Cursor edits. Skills needed no copy:
  Copilot and Cursor both load `.claude/skills/`.
  `test/agent-config.test.ts` checks that hook scripts exist and that the
  Copilot setup pins match CI.

- **`yarn verify`** — one script with every check CI runs, in CI order; CI
  runs it verbatim (`scripts/verify.mjs`), so "passes locally" and "passes
  CI" mean the same thing. `--from=<step>` resumes after a fix. The smoke test
  moved to `scripts/smoke.mjs` and runs in a throwaway HOME: it used to write
  to the real `~/.m-control/config.json`. Required config for it now comes
  from each tool's `test/smoke-config.json` instead of the workflow file.

- **`yarn new:tool`** — scaffolds a tool from a template (id filled in
  everywhere, protocol test, CHANGELOG entry). The node and python templates
  now read their id and `requiredConfig` from `manifest.json` and fail with a
  recoverable `CONFIG_MISSING` on their own.

- **`yarn new:adr`** (next number, header filled) and **`yarn release`**
  (moves `[Unreleased]`, bumps every `package.json`, runs verify, commits and
  tags; never pushes).

- **Mechanical checks for what used to be checklists:** a per-tool
  conformance suite (layout, README documents every config key, smoke config,
  malformed request and missing config both end in a well-formed error),
  docs checks (links, quoted paths, skills indexed), ADR numbering, and a
  JSON Schema for manifests (`packages/core/schemas/manifest.v1.schema.json`)
  held in parity with `validateManifest`. Shared tool-test helpers in
  `test-support/` (`runTool`, `expectProtocol`).

- **Linting for everything:** tool and script JS (ESLint + Prettier), Python
  (ruff), PowerShell (PSScriptAnalyzer against the Windows PowerShell 5.1
  profile, so PS7-only syntax fails on Linux CI too). Tests are type-checked.
  Versions pinned in `linters.json`; `yarn setup:linters` installs them. CI
  runs Python 3.10, the minimum tools support.

- **Skills** `add-tool`, `change-contract`, `write-adr`, `release` and
  `author-deck-profile`, indexed in `AGENTS.md` → "Procedures (skills)" so
  every agent can follow them. `REVIEW.md` lists what reviewers check beyond
  `yarn verify`. `tools/artifacts/stream-deck/docs/spec-format.md` documents
  the `*.deck.json` format.

- **Claude Code hooks** (`.claude/hooks/`): set up cloud sessions, format
  edited TS/JS.

- **`stream-deck` tool** (`tools/artifacts/stream-deck/`, ADR-0010 "Generated
  artifacts"): builds an Elgato Stream Deck profile from declarative
  `*.deck.json` packs and installs it in place of the previous version. Packs
  can live outside the repo (`tools.stream-deck.packDirs`); an absent pack is a
  no-op. `check=true` validates and builds without writing. Install refuses
  while the Stream Deck app runs, backs up the old profile, swaps by rename,
  and recovers from a run killed mid-swap. Runs under Windows PowerShell 5.1.

- **Per-tool run budgets** — a manifest may declare `timeoutMs`, and config
  gains `timeouts` (`default`, and `tools` keyed by id). Precedence:
  `timeouts.tools[id]` > `manifest.timeoutMs` > `timeouts.default` > 30 s.
  Previously the 30 s was hard-coded, so a tool that needed longer (a full
  Stream Deck install measured ~21 s and sometimes overran) could not run
  reliably. Invalid values are rejected at discovery.

- **`optionalConfig` in manifests** — keys a tool reads when present. A tool
  receives the union of `requiredConfig` and `optionalConfig`; before this,
  optional keys were never delivered.

- **`mctl doctor` checks required config** — reports every tool whose
  `requiredConfig` keys are unset or empty, naming the keys and the file.

- **`AGENTS.md`** — one canonical guide for AI coding agents (layout,
  commands, contracts, adding a tool, code rules). `CLAUDE.md` imports it; the
  Cursor and Copilot files point at it.

- **`logi-options` tool** (`tools/artifacts/logi-options/`, ADR-0011): Logitech MX Master 4
  button, gesture, and per-app profiles from declarative `*.logi.json` packs. Options+
  keeps its configuration in one JSON document owned by a running agent, so applying
  is a guarded transaction: backup, stop agent, surgical patch, restart, decompile
  what the agent kept, and roll back on mismatch. It is budgeted inside mctl's 30 s
  kill timeout. `check=true` doubles as a spec-vs-live drift report, and
  `mode=export` adopts changes made in the UI. The compiler reproduces UI-written
  cards byte-for-byte from Logitech's installed catalogs (none are vendored).
  Personal packs live outside the repo via `tools.logi-options.packDirs`. Includes
  the reverse-engineering notes (`docs/internals.md`), a maintenance method for
  Options+ updates, and the `author-logi-profile` Claude skill.

- **`agent-status` v0.3: `cursor-ide` provider** — sessions inside the Cursor
  desktop app now show up. The Cursor API only lists cloud Background Agents, so
  IDE chats are read from Cursor's local SQLite state (`workspaceStorage` +
  `globalStorage` `state.vscdb`, via dependency-free `node:sqlite` with a
  `--experimental-sqlite` re-exec fallback): last speaker determines
  awaiting-input vs idle, and a process scan demotes everything to closed when
  Cursor isn't running. The cloud `cursor` provider now explains itself when it
  returns 0 agents.

- **`agent-status` v0.2: verified liveness** — statuses are no longer log-file
  guesses. `mctl run agent-status setup=claude-hooks` installs Claude Code
  lifecycle hooks (SessionStart/UserPromptSubmit/Stop/Notification/SessionEnd)
  that maintain a live-session registry (`~/.m-control/state/claude-sessions.json`)
  with PIDs; the tool verifies each PID on every run, so closed/killed terminals
  report as closed instead of `awaiting-input`, and stale registry entries are
  pruned. Without hooks, a process scan guarantees nothing is reported as
  `awaiting-input` when no `claude`/`codex` process is running. Agents now carry
  a `verified` flag; unverified statuses are marked in the output.

- **`agent-status` tool** (`tools/agents/agent-status/`) — one dashboard for pending
  AI coding-agent sessions across providers: local Claude Code and Codex CLI session
  logs, Cursor background agents (API), and GitHub Copilot coding-agent PRs (API).
  Reports who is `awaiting-input` vs `working` vs `failed`; providers without config
  or local data are skipped gracefully. Optional config lives under
  `tools.agent-status` (Cursor API key, GitHub token). First real tool in the
  `tools/agents/` category.

- **Multi-runtime execution** — `ProcessRunner` runs all four runtimes (node, python,
  dotnet, powershell); the runtime only changes the spawn command. Interpreters can be
  overridden per machine via `runtimes` in the config. See ADR-0006. `hello-python`
  (`tools/misc/hello-python/`) proves the polyglot pipeline end to end.
- **Config-driven tool discovery** — tools roots resolve from `M_CONTROL_TOOLS_ROOT`
  env var → `paths.toolsRoots` in config → repo `tools/` fallback. Fixes the globally
  installed `mctl` finding no tools (it relied on a repo-relative path). Multiple roots
  are supported; duplicate tool ids are reported. See ADR-0007.
- **`mctl init` and `mctl doctor`** — `init` creates the config (registering the repo's
  `tools/` when run from a checkout); `doctor` diagnoses config validity, tools roots,
  discovery warnings, and runtime availability, exiting non-zero on failure.
- **Tool input from the command line** — `mctl run <id> key=value ...` passes bare
  key=value pairs as the tool's input (values arrive as strings).
- **Linux/macOS installer** (`scripts/install.sh`) — mirrors `install.ps1`: builds,
  copies the bundle to `~/.m-control`, creates `mctl`/`mm` wrappers in `~/.local/bin`,
  and registers the repo tools root in the config.
- **Vitest test suite** for `@m-control/core` (discovery, config, spawn-command
  resolution) wired into `yarn test` and CI. See ADR-0008.
- **AI assistant structure** — `.claude/skills/` for Claude Code project skills,
  `.cursor/rules/m-control.mdc` for Cursor, `.github/copilot-instructions.md` for
  Copilot. Assistant files are thin pointers; `CLAUDE.md` + `docs/` stay canonical.

### Changed

- **`mctl run` tells the shell how the run ended.** It exited `0` even after an
  `error` event, a crash or a timeout, so scripts and macros could not see a
  failure. Now: `0` success, `1` after an `error` event (or when mctl could not
  start the run), `2` when the tool crashed or a guardrail stopped it.
  **Migration:** nothing for tools, manifests or config. A script that calls
  `mctl run` and stops on a non-zero exit (`set -e`, `&&`, `$LASTEXITCODE`)
  now stops on failures it used to miss.

- **A tool that exits non-zero without an `error` event is reported** as
  `TOOL_CRASH`, and so is one killed by a signal. An uncaught exception in a
  node or python tool ends with exit `1` and no event, which used to look like
  a quiet success.

- **Discovery stops at a tool's directory.** A directory holding
  `manifest.json` is a tool; discovery no longer scans below it, so a tool can
  ship files named `manifest.json` (chrome-bridge's extension) without `mctl`
  reporting them as broken tool manifests. No tool nested one before, so
  nothing to migrate.

- **`stream-deck` enforces its required config.** With `profileName` or
  `packDirs` unset it used to carry on (on Windows, toward installing the
  shared pack under the spec's name) and fail later with a null-path error.
  It now fails first with `CONFIG_MISSING`, naming the keys. It also emits
  `started` before an error about an unreadable request.

- **Manifests with non-string-array `tags` are rejected** at discovery; they
  were silently accepted.

- **Toolchain pinned:** Yarn via `packageManager`, Node via `.nvmrc` (22),
  Python via `.python-version` (3.10). `engines.node` is `>=20` (Vitest 4
  already required it).

- **Open config schema** — `MControlConfig.tools` is now `Record<string, section>`;
  adding a tool never requires a change to `@m-control/core`. Existing configs remain
  valid (`configVersion` stays 1).
- **`extractToolConfig` resolves `requiredConfig` keys against the `tools` section**
  (previously resolved against the config root, so every key came back undefined).
- **`workspaceRoot` is now the invoking directory** (`process.cwd()`), not the mctl
  install location.
- **Tool templates rewritten** — `templates/node-tool/` and `templates/python-tool/`
  replace the pre-monorepo `templates/tool-boilerplate/`, which produced tools that
  failed manifest validation.

- **`logi-options` declares `timeoutMs: 30000`** — its transaction budgets
  against exactly 30 s; without a declaration a lower `timeouts.default`
  could kill it while the Options+ agent is stopped. A test keeps the two
  numbers equal.
- **CI smoke test** — `doctor` must fail on a fresh config, then pass once
  the workflow supplies each tool's required keys. CI was red since `doctor`
  started checking required config.
- **Docs brought in line with the code** — `constraints.md` and
  `CODING-GUIDELINES.md` rewritten to rules the code follows; QUICKSTART
  (missing `mctl init`, invalid manifest example), ONBOARDING,
  PROJECT-CONTEXT, README, CONTRIBUTING, execution-model, and the
  implement-tool / design-review / write-adr prompts updated.
- **Claude Code settings** — shared permissions moved to
  `.claude/settings.json`; `.claude/settings.local.json` and
  `CLAUDE.local.md` are no longer tracked.

- **`mctl init` writes a tool-agnostic config** — the embedded template no
  longer contains sections for `azdo`, `k8s`, `obsidian` (never tools) or
  `agent-status`. Core held tool-specific keys, contradicting the open schema,
  and they went stale. Tools document their keys in their README; `mctl doctor`
  names missing required ones. Existing configs are unaffected.

- **Branching: trunk-based on `main`** (ADR-0012, supersedes ADR-0005). The
  `main` + `develop` model hadn't been followed since March; `develop` is
  retired and CI no longer triggers on it. Known-good versions are release
  tags.

### Fixed

- **`agent-status` no longer hangs on a large Cursor store.** With a 10.6 GB
  global store the `cursor-ide` provider ran past the 30 s budget and took the
  other providers' results with it. Its query used `LIKE`, which cannot use the
  key index, and so read the whole file; it is now a key range. The provider
  also runs in its own process, which is stopped after 12 s
  (`providerTimeoutSeconds`), and a locked database is copied only up to
  256 MB. Any provider that breaks or times out is reported as failed
  (`"failed": true`) while the others still return.

- **Dev dependencies: 0 known vulnerabilities** (was 45 high, 24 moderate, all
  in ESLint, typescript-eslint and Vitest, none in what mctl ships). Vitest
  4.1.11; brace-expansion, js-yaml, flatted, picomatch, nanoid and
  source-map-js re-resolved to patched releases within their existing ranges.
  Supersedes Dependabot PRs #2 (flatted) and #3 (picomatch).

- **`stream-deck` script keys run their script.** They were Stream Deck "Open
  Application" actions on `pwsh.exe` with the script in `args`, which the app
  ignores on Windows: a press opened a bare pwsh with the user's profile, or
  only focused a pwsh window that was already open. A `script` key is now an
  "Open" action on a generated `.vbs` launcher that starts a new, visible
  `pwsh -NoProfile -File <script>`. Launchers are written on install to the new
  optional `stream-deck.launchersDir` (default
  `%LOCALAPPDATA%\m-control\stream-deck\launchers`), and stale ones are
  removed. The result lists them as `launchers` and `removedLaunchers`.

- **Actions Ring folders** (`logi-options`, ADR-0013 amended). A Ring slot can
  hold `{"folder": {"label": …, "items": [1-4 actions]}}`, the shape Options+
  allows (no folder inside a folder, no gaps). `mode=export` used to refuse any
  Ring with a folder, and the Global Ring ships with one, so neither a full
  backup nor a per-app Ring copied from Global was possible. Export now writes
  folders, and their macros as `raw` copies that work in another app's Ring.

- **Actions Ring items keep their icons** (`logi-options`, ADR-0013 amended).
  LogiPluginService keeps an item's picture in `ActionIcons/<reference>.ict`
  next to the profile, which the tool didn't copy: a Ring copied from Global
  into Chrome showed its macros and folder as bare text. Any Ring action but
  `nothing` now takes an `icon`: a `.svg`, `.png` or `.ict` file relative to
  the spec, or the `.ict` document that `mode=export` now writes for every
  item that has one. Icons are written in the same transaction, backed up and
  restored with the profile, removed with the tool's own items, and left alone
  when a spec has none. They are not part of an item's id.

- **A guardrail stops everything the tool started.** On a timeout (or the
  output/event caps) the runner used to stop only the tool process. On Windows
  that is TerminateProcess, which never reaches children, so yt-download's
  yt-dlp and ffmpeg kept downloading unsupervised after `RUNNER_TIMEOUT`.
  The runner now stops the whole tree: `taskkill /T /F` on Windows, SIGTERM to
  every descendant from a `ps` snapshot elsewhere (`runner/kill-tree.ts`). A
  process that must outlive the run must not be the tool's descendant
  (`constraints.md` §4): logi-options now starts the Options+ agent through
  `cmd /c start`, so a timed-out apply can't take the agent down with it.

- **`logi-options` crashing on non-ASCII output.** It emits events with
  `ensure_ascii=False`, but on Windows Python gives a pipe the ANSI code page,
  so any non-ASCII text failed as `INVALID_INPUT`. stdin and stdout are now
  UTF-8, as mctl expects.
- **`yarn verify` timing out on Windows.** `test/manifest-schema.test.ts`
  walked the whole repo (`node_modules` and `.git` included) before filtering
  for manifests; it now walks only `tools/` and `templates/`. The agent-status
  protocol tests get a 30 s budget: on Windows each run lists processes
  through `powershell.exe` + `Get-CimInstance`, which can take longer than
  Vitest's 5 s default.
- **CRLF checkouts failing lint.** `.gitattributes` pins LF in every working
  tree regardless of `core.autocrlf` (CRLF only for `.cmd`/`.bat`).

### Removed

- `package-lock.json` (the repo uses Yarn), `.claude/rules/` (restated
  `AGENTS.md`), `docs/ai/ANTI-PATTERNS.md` (partly hypothetical and partly
  wrong — its real lessons moved to `LESSONS-LEARNED.md`), `DOCS-STRUCTURE.md`
  (merged into `docs/README.md`), and `docs/ai/PROMPTS/` (replaced by skills;
  the Stream Deck import recipe moved to
  `tools/artifacts/stream-deck/docs/import-existing-setup.md`).

- `config/config.template.json` — copied into `~/.m-control/` by the
  installers but read by nothing; the installers now delete the leftover copy.
- Pre-monorepo design docs (`architecture/OVERVIEW.md` old version,
  `plugin-contract.md`, `context-model.md`, `diagrams/plugin-flow.mmd`) moved
  to `docs/archive/` with a superseded banner; a new `OVERVIEW.md` describes
  the current system.
- `docs/00-DOCS-STRUCTURE.md` (stale duplicate of root `DOCS-STRUCTURE.md`) and
  `.cursorrules` (described the pre-monorepo architecture).

### Known issues

- `scripts/install.ps1` can register the tools folder a second time when the
  config already has it in another spelling (`c:/x/tools/`). Every command then
  warns about duplicate tools. Keep one entry in `paths.toolsRoots`; the fix is
  B-030.

---

## [0.2.0] - 2026-02-28

### Added

- **GitHub Actions CI pipeline** (`.github/workflows/ci.yml`) — runs typecheck, lint, build,
  and smoke test on every push and PR to `main` and `develop`. This makes breakage visible
  immediately rather than at install time. The smoke test (`node apps/mctl/dist/bundle/index.js --help`)
  catches bundle regressions that type-checking alone would miss.

- **Branching strategy** — `main` (stable, tagged releases) + `develop` (active work, direct
  commits while solo). See `docs/adr/0005-branching-strategy.md` for rationale. The two-branch
  model gives a stable release anchor without the ceremony of full Git Flow for a single
  developer.

- **GitHub issue templates** (`.github/ISSUE_TEMPLATE/feature.md`, `bug.md`) — structured
  templates with labels so issues carry enough context without free-form prompting.

- **`typecheck` script in root `package.json`** — `yarn typecheck` now runs `tsc --noEmit`
  in every workspace. Previously type-checking was only possible per-package.

- **ADR-0005** (`docs/adr/0005-branching-strategy.md`) — records the branching decision,
  the alternatives considered (trunk-based, full Git Flow), and when to revisit.

### Changed

- **`QUICKSTART.md`** — complete rewrite for the current monorepo state. Removed all
  references to the old single-package structure, `npm`, `esbuild`, and Polish-language
  sections. Now covers Yarn workspaces, build order, the ncc bundle path
  (`apps/mctl/dist/bundle/index.js`), and the Windows installer.

- **`README.md`** — updated project structure diagram, build instructions (Yarn not npm),
  dist path, and added branching strategy summary.

- **`docs/ai/PROJECT-CONTEXT.md`** — updated to reflect monorepo structure, CI pipeline,
  branching strategy, GitHub Projects as backlog, and correct build output path.

- **`CONTRIBUTING.md`** — added branching strategy section, CI step-by-step table,
  CI failure diagnosis guide, and updated all commands from npm to Yarn.

---

## [0.1.1] - 2026-02-25

### Added
- Monorepo migration to Yarn workspaces (`apps/mctl`, `packages/core`)
- ncc bundling — single self-contained `apps/mctl/dist/bundle/index.js`
- Tool Protocol v1 — NDJSON stdout / JSON stdin / exit codes (ADR-0003)
- `hello-world` reference tool in `tools/misc/hello-world/`
- Tool discovery via `discoverTools()` — no registration step required

### Changed
- Build output path changed from `dist/mctl.js` to `apps/mctl/dist/bundle/index.js`
- Build command changed from `npm run build` to `yarn build` (run from monorepo root)

---

## [0.1.0] - 2025-02-18

### Added
- Initial project setup with TypeScript orchestrator
- Command registry with grouped commands
- Config manager with automatic initialization
- First test command: `hello-world`
- Interactive TUI mode using prompts library
- Direct command execution support
- Help command (`--help`)
- Aliases: `mctl` and `mm`
- ESLint and Prettier configuration
- VS Code / Cursor workspace configuration
- Build system (TypeScript + esbuild)
- Windows PowerShell installer script
- Documentation structure:
  - Project vision and architecture docs
  - AI-first documentation (PROJECT-CONTEXT, CODING-GUIDELINES, ANTI-PATTERNS)
  - Architecture Decision Records (ADR) system
  - Code templates and boilerplates
  - Custom AI prompts library

---

## Version format

**[MAJOR.MINOR.PATCH]**
- **MAJOR:** Breaking changes
- **MINOR:** New features (backward compatible)
- **PATCH:** Bug fixes (backward compatible)

## Change categories

- **Added:** New features
- **Changed:** Changes in existing functionality
- **Deprecated:** Soon-to-be removed features
- **Removed:** Now removed features
- **Fixed:** Bug fixes
- **Security:** Vulnerability fixes

---

[Unreleased]: https://github.com/m-control-software/m-control/compare/v0.4.0...HEAD
[0.4.0]: https://github.com/m-control-software/m-control/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/m-control-software/m-control/releases/tag/v0.3.0
