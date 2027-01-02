# hub Specification

## Purpose

The life of the hub, the process of m-control that runs all day: how many run, where it keeps its files, how it ends,
what it leaves behind, and what it does with the sessions that it reads. The commands are in `cli`, and what it answers to its clients in `hub-api`. What
happens to it when the version changes is in `installation`.

## Requirements

### Requirement: One hub per state folder
At most one hub SHALL run for one state folder, also when two are started at the same moment, when an earlier one was
killed, and when the path of the folder is spelled in different ways. A hub that was killed SHALL NOT keep the next one
from starting.

#### Scenario: Two starts at the same moment
- **WHEN** `mctl hub start` is run twice at the same moment
- **THEN** one hub runs, and both commands say so and exit with 0

#### Scenario: After a crash
- **WHEN** the process of the hub is killed and the user runs `mctl hub start`
- **THEN** a hub runs, without anything to clean up by hand

### Requirement: The hub of a checkout has a place of its own
The hub of a checkout SHALL use the state folder `~/.m-control/state-dev` and the port 29641. The hub of an installed
version SHALL use `~/.m-control/state` and the port 29640, the same for every version. `mctl` and the hub of a checkout
SHALL NOT use those. All checkouts share one state folder, so one development hub runs at a time.

#### Scenario: The folder of the installed version
- **WHEN** the hub of a checkout is started and stopped
- **THEN** nothing in `~/.m-control/state` has changed

#### Scenario: A second checkout
- **WHEN** the hub of one checkout runs and the user runs `mctl hub start` in another one
- **THEN** no second hub starts, the message names the folder that the running one belongs to, and the exit code is 1

#### Scenario: Installed and development side by side
- **WHEN** the installed hub runs, and the hub of a checkout is started and stopped
- **THEN** both run at the same time, and the installed one goes on as the same process

### Requirement: The place and the port can be replaced
`M_CONTROL_STATE_DIR` SHALL replace the state folder and `M_CONTROL_HUB_PORT` the port, for every copy. Neither SHALL
change the other. A port that is not a whole number from 0 to 65535 SHALL keep the hub from starting. With 0, the system
chooses a free port, and `mctl hub status` shows it.

#### Scenario: Another state folder alone
- **WHEN** a hub runs, and a second one of the same copy is started with only `M_CONTROL_STATE_DIR` set to another
  folder
- **THEN** the second one does not start, and the message says that the port is in use

### Requirement: A port in use is an error
The hub SHALL NOT look for another port by itself. When its port is in use or the system does not allow it, the hub
SHALL NOT start, and the message SHALL name the port and what to do.

#### Scenario: Another program has the port
- **WHEN** another program listens on the port of the hub and the user runs `mctl hub start`
- **THEN** no hub runs, the message names the port, and the exit code is 1

### Requirement: Only the user's own account can command the hub
The commands to the hub SHALL travel over a channel of the operating system that no website and no other machine without
the user's sign-in can use. Another user of the machine SHALL NOT be able to send a command, unless that user is an
administrator. What is not a known command SHALL change nothing, and a client that sends nothing, too much or no JSON
SHALL NOT keep others from being answered.

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, connects to the channel
- **THEN** no command from that user reaches the hub

#### Scenario: Rubbish
- **WHEN** a client sends something that is no command, or half of one and then nothing
- **THEN** the hub goes on, and `mctl hub status` is answered

### Requirement: A clean stop
On `mctl hub stop`, and in the foreground on Ctrl+C, the hub SHALL accept no new request, finish the ones that run for
at most 3 seconds, close all connections, write that it stopped to its log, and end with exit code 0. A connection
without a request SHALL NOT delay it. All of it SHALL take at most 5 seconds; a hub that needs longer SHALL end with
exit code 1. A file that hangs SHALL NOT keep the hub from ending in that time. Its exit code MAY be another one then.

#### Scenario: A request that runs
- **WHEN** a request takes one second and the hub is stopped meanwhile
- **THEN** the request gets its answer, and then the hub ends

#### Scenario: An open page
- **WHEN** a browser keeps a connection open without a request, and the hub is stopped
- **THEN** the hub ends within a second

#### Scenario: A file that hangs
- **WHEN** a read of a file has not come back for a minute, and the user runs `mctl hub stop`
- **THEN** the log says that the hub stopped, its process is gone within 5 seconds, and nothing is ended by force

### Requirement: The hub keeps a log with a limit
The hub SHALL write a log to `logs/hub.log` in its state folder, one JSON object per line, each with the time in UTC, a
level and an event. It SHALL log its start with its version, its stop with the reason, and a fault of its own. Together
with the part before it, `hub.1.log`, the log SHALL NOT take more than 10 MB, also while another program reads it. A log
that cannot be written SHALL NOT end the hub, and `mctl hub status` SHALL say so.

#### Scenario: The limit
- **WHEN** the log reaches half of the limit
- **THEN** its content becomes `hub.1.log`, replacing the one before, and `hub.log` begins again

#### Scenario: A crash before the log is open
- **WHEN** the hub fails while it loads
- **THEN** `mctl hub start` prints the reason, and it is in `logs/hub.stderr.log`

### Requirement: The log stays whole
Every line of the log SHALL be whole, also after a disk was full or a hub crashed while it wrote. A log that is deleted
SHALL be made again while the hub runs.

#### Scenario: Deleted while the hub runs
- **WHEN** somebody deletes `hub.log` and then runs `mctl hub status`
- **THEN** the file is there again and says in its first line that it was gone

#### Scenario: A full disk
- **WHEN** a line does not fit on the disk, and there is room again for the next one
- **THEN** every line in the log is a JSON object, and only the first of the two is missing

### Requirement: The log has no content and no credentials
The log SHALL NOT hold the body, the headers, the query or the path of a request, a credential, or a title, a branch,
a project or a folder of a session. For a fault while a request is answered, it SHALL hold the route, the kind of the
fault and the places in the code of the hub and of Node, and no other part of it: not its message, and nothing that
does not look like a kind, a code or a place.

#### Scenario: A fault that quotes data
- **WHEN** answering a request fails with an error whose message has a part of the request in it
- **THEN** the log names the route and where it failed, and has nothing from the request

#### Scenario: A session in a folder with a name
- **WHEN** a session is read whose folder and title are names of the user
- **THEN** no line of the log has either

### Requirement: The hub remembers its devices without their credentials
The hub SHALL keep the devices that it issued a lasting credential to in the file `devices.json` in its state folder,
and SHALL know them again after a restart, an update and a rollback. Neither that file nor any other file of the hub
SHALL hold a credential or a one-time code: of a credential the hub keeps a digest. The installed hub and the hub of a
checkout SHALL each have their own devices, and a credential of one SHALL NOT work for the other.

#### Scenario: After a restart
- **WHEN** a browser has signed in, and the hub is stopped and started
- **THEN** a request with the credential of that browser is answered as the same device

#### Scenario: Reading the file
- **WHEN** somebody reads every file in the state folder after a browser has signed in
- **THEN** neither the credential nor the code is in any of them

#### Scenario: The other hub
- **WHEN** a credential of the installed hub is sent to the hub of a checkout
- **THEN** the answer is 401

### Requirement: No device is lost while another one is saved
A change of `devices.json` SHALL be whole or not there at all, also when the hub crashes meanwhile and when the disk is
full. The devices from before SHALL stay known.

#### Scenario: A crash while a device is saved
- **WHEN** the hub is killed after it has written the new list, and before that took the place of the old one
- **THEN** the next hub knows every device from before, and what was left over does no harm

#### Scenario: Another program has the file for a moment
- **WHEN** a scanner has `devices.json` open while the hub reads or replaces it, which Windows refuses then
- **THEN** the hub tries again for a second or two, and no device is lost

### Requirement: Versions share the file of devices
A hub SHALL keep in `devices.json` what it does not know: a field, a kind of client, a scope. A scope that it does not
know SHALL allow nothing. A credential that one version issued SHALL work with every other version that reads the same
file.

#### Scenario: Back to an older version
- **WHEN** a newer hub has written a field and a scope that an older hub does not know, and the older hub adds a device
- **THEN** the field and the scope are still in the file, and the newer hub finds them again

### Requirement: A damaged file of devices does not stop the hub
When the content of `devices.json` is not a list of devices that the hub understands, the hub SHALL start without
devices, SHALL keep that file under another name, and SHALL say so in its log. Every client then has to get a new
credential.

#### Scenario: A file that was cut off
- **WHEN** `devices.json` ends in the middle and the hub is started
- **THEN** the hub runs, the old file is kept next to the new one, and a credential from before is answered with 401

### Requirement: A file of devices that cannot be opened is left alone
When `devices.json` is there and the hub cannot open it, also after it has tried for a second or two, the hub SHALL
start without devices and SHALL say so in its log. It SHALL NOT move, change or replace the file, and SHALL hand out no
credential to a browser until it is started again. A hub that can open the file then SHALL know every device in it.

#### Scenario: Another program keeps the file
- **WHEN** the hub is started while another program lets nobody open `devices.json`, and is started again later
- **THEN** the first of the two runs and answers its health, a sign-in there is answered with `INTERNAL`, and a browser
  that had signed in before works again with the second one

### Requirement: The local channel hands out the first credential
Over the channel that only the user's own account can use, the hub SHALL hand out the credential of `mctl` and a
one-time code for a browser, and SHALL hand out neither in any other way. The credential of `mctl` SHALL be valid until
that hub stops and SHALL be in no file. A hub that starts or stops SHALL hand out neither. A hub that does not know these
commands SHALL answer as for any unknown command.

#### Scenario: mctl asks
- **WHEN** `mctl` asks a running hub for its credential, and sends a request with it
- **THEN** the request is answered as the device of the command line

#### Scenario: After a restart of the hub
- **WHEN** the hub is stopped and started, and a request carries the credential that `mctl` got before
- **THEN** the answer is 401, and `mctl` gets a new one by asking again

#### Scenario: While it stops
- **WHEN** a hub waits for the end of a request because it was told to stop, and somebody asks for a credential or a code
- **THEN** it hands out neither

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, asks the channel for a credential or a code
- **THEN** that user gets neither

### Requirement: A stop ends every stream
On a stop, the hub SHALL close every event stream with the code 1001 before it finishes its requests, and SHALL cut a
stream whose client does not answer. Streams SHALL NOT make a stop take longer than its 5 seconds.

#### Scenario: Open dashboards
- **WHEN** three clients have a stream, one of them does not answer any more, and the hub is stopped
- **THEN** the two that answer see the code 1001, and the hub ends within its limit with exit code 0

### Requirement: Every start of the hub begins a new history of changes
The hub SHALL keep the changes that it sends on its streams in memory only. After a restart, no cursor from before SHALL
be good, and every client SHALL get a snapshot.

#### Scenario: A restart
- **WHEN** the hub is stopped and started while a dashboard is open
- **THEN** the dashboard gets a snapshot when it connects again, and no file of the state folder holds a change or a
  cursor

### Requirement: The hub proves itself on the local channel
At each start a hub SHALL make a new random proof, SHALL keep it in its record `hub.json` in the state folder from
before it can be asked until it has stopped, and SHALL send it with every answer on the local channel, also with a
refusal. On Linux only the user SHALL be able to read the record.

#### Scenario: Two starts
- **WHEN** a hub is started, stopped and started again
- **THEN** the record has a proof each time, and the second one is another

#### Scenario: A refusal
- **WHEN** a client sends a command that the hub does not know, or asks for a credential while the hub starts
- **THEN** the refusal carries the proof of the record

### Requirement: The proof is nowhere else
The proof SHALL be in no log, in no answer of the HTTP API and in no output of a command, and no client SHALL send it to
the hub. It opens nothing: who knows it can only pass for that one hub.

#### Scenario: Not anywhere else
- **WHEN** a hub has run, answered its health and was asked by `mctl hub status`
- **THEN** the proof is neither in its log, nor in the answer of the health, nor in what the command printed

### Requirement: The record belongs to the hub that runs
A hub that finds its record gone or changed while it runs SHALL write it again. When it cannot, it SHALL go on and say so
in its log once, until the record is there again. A hub that does not become the hub of its state folder SHALL leave no
record of itself.

#### Scenario: The record is deleted while the hub runs
- **WHEN** somebody deletes `hub.json` of a running hub and then runs `mctl hub status`
- **THEN** the command shows the hub as running, and the record is there again with the same proof

#### Scenario: The channel is taken
- **WHEN** another program has the channel of a state folder and a hub is started there
- **THEN** that hub ends, and no record of it is left

### Requirement: The hub keeps what must survive a restart in one store
The hub SHALL keep its lasting data in the file `hub.db` in its state folder, and SHALL find it again after a restart,
after a crash and after the computer was turned off. The installed hub and the hub of a checkout SHALL each have their
own. The store SHALL NOT hold a title or a branch of a session, the body of a request, a credential or a one-time code.
After a clean stop the state folder SHALL be free to be moved or deleted.

#### Scenario: After a restart
- **WHEN** a browser signs in, and the hub is stopped and started
- **THEN** the record of that sign-in is still in the audit

#### Scenario: Killed while it writes
- **WHEN** the process of the hub is killed while it writes to the store, and the hub is started again
- **THEN** it starts, and every record is either there in full or not at all

#### Scenario: After a stop
- **WHEN** the hub has stopped
- **THEN** the state folder can be deleted, on Windows too

### Requirement: A newer hub changes the store in one step
When a hub finds a store with an older layout, it SHALL first make a copy of it in `backups/` in the state folder, and
then change the layout so that either the whole change happens or none of it. When the change fails, the store SHALL be
as it was, the hub SHALL NOT start, and it SHALL say why, that nothing was changed, and how to go back to the version
from before. The hub SHALL keep the two newest copies.

#### Scenario: A migration
- **WHEN** a hub with a newer layout is started on a store with records of an older one
- **THEN** it runs, the records are there, and a copy from before is in `backups/`

#### Scenario: A migration that fails
- **WHEN** a change of the layout fails in its middle
- **THEN** the hub does not start and says so, and the hub of the older version starts on that store as before

### Requirement: An older hub uses a newer store when it can
A store SHALL say whether a hub of an older layout can still use it. When it can, an older hub SHALL run on it and SHALL
keep what the newer hub wrote. When it cannot, the older hub SHALL NOT start and SHALL change nothing. Its message SHALL
say in plain words what happened, name the version that changed the store, and give every way on that exists: back to
that version, and the copy from before the change.

#### Scenario: A rollback after the newer version added a table
- **WHEN** a newer hub has added to the layout and written records, and the older hub is started on that store
- **THEN** it runs, and the newer hub finds its records again later

#### Scenario: A rollback after the newer version took something away
- **WHEN** the store says that older hubs cannot use it, and an older hub is started
- **THEN** it does not start, and the store is unchanged
- **AND** the message names the newer version and both ways on

#### Scenario: No copy is left
- **WHEN** an older hub cannot use the store, and `backups/` has no copy from before the change
- **THEN** the message names only the way back to the newer version

### Requirement: A damaged store does not stop the hub
When the file `hub.db` is damaged, is no store, or lacks something that belongs to its layout, the hub SHALL keep that
file under another name and start with an empty store. The hub SHALL check the file at every start, also for damage that
reading alone does not show.

#### Scenario: A file that is no store
- **WHEN** `hub.db` holds something else, and the hub is started
- **THEN** the hub runs with an empty store, and the old file is next to it under another name

#### Scenario: A damaged page
- **WHEN** a part of `hub.db` was overwritten, in a way that reading a record does not show, and the hub is started
- **THEN** the hub runs with an empty store, and the old file is kept

#### Scenario: Damage next to the store
- **WHEN** the hub was killed, and the file next to `hub.db` that has the latest changes is damaged
- **THEN** the hub goes on with what came before the damage, and cannot notice that something is missing

### Requirement: A store that can be a good one is left alone
Damage SHALL count only when it is found for as long as the hub waits for a lock, and the file can be read in full and
does not change meanwhile. When the store cannot be opened for another reason, the hub SHALL NOT start and SHALL leave the
file as it is. The message SHALL say what is wrong and what to do.

#### Scenario: A file that another program holds
- **WHEN** another program keeps the store locked, and the hub is started
- **THEN** the hub does not start and says why, and the store is unchanged

#### Scenario: A full disk
- **WHEN** the disk is full, and the hub is started
- **THEN** the hub does not start and says that the disk is full, and the store is unchanged

#### Scenario: A file that is still being written
- **WHEN** another program copies a good store into the state folder, and the hub is started before the copy is complete
- **THEN** the file is not set aside while it changes at least once a second: the hub waits for the end of the copy and
  runs with that store, or it does not start
- **AND** a copy that pauses for more than a second can be taken for damage: the hub then starts with an empty store, and
  the file is kept under another name

#### Scenario: A folder with that name
- **WHEN** `hub.db` is a folder, and the hub is started
- **THEN** the hub does not start, the message says that it is a folder and to move it away, and nothing in it is changed

### Requirement: The hub tells what was wrong at its start without being asked
When a hub replaced a damaged store at its start, replaced a damaged file of devices, or could not open the file of
devices, it SHALL say so in its log, in its answer to a question for its status, and in the first message of every
event stream of a device with `admin`, for as long as it runs. When a hub has replaced one of the two and then did not
start after all, the next hub that runs SHALL say it. No such notice SHALL hold a path.

#### Scenario: A dashboard connects
- **WHEN** the hub has started on a damaged store, and a dashboard opens its stream an hour later
- **THEN** the first message says that the store was replaced

#### Scenario: A good start
- **WHEN** nothing was wrong at the start of the hub
- **THEN** the first message of a stream has an empty list of notices

#### Scenario: The hub that replaced it did not start
- **WHEN** a hub has replaced a damaged file of devices and then finds its port in use, and the next hub runs
- **THEN** that one says that every browser has to sign in again

#### Scenario: After the next start
- **WHEN** the hub is stopped and started again, and finds nothing wrong
- **THEN** no notice is told any more

### Requirement: The trial of a version tries the store without a file
The trial of a hub before a switch (`--check`) SHALL make a store in memory with every change of the layout from the
first one, and SHALL write and read through every part of the hub that uses the store. It SHALL fail when that fails.
It SHALL NOT open, read or change the store of the state folder or any other file outside of its own version.

#### Scenario: A version whose layout cannot be built
- **WHEN** a version has a change of the layout that fails on an empty store, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: Next to a hub that runs
- **WHEN** the trial runs while a hub of another version uses the store
- **THEN** no file in the state folder was opened or changed by the trial

### Requirement: The hub records which device was added
The hub SHALL keep an audit in its store. For every device that is added it SHALL write one record, with the time, the
id of the device, its kind, its place and its scopes. A record SHALL NOT hold a credential, a one-time code or anything
made from one. The hub SHALL keep a record for one year. A record that cannot be written SHALL NOT undo the sign-in.

#### Scenario: A sign-in
- **WHEN** a browser trades a one-time code for a credential
- **THEN** the audit has one record for the new device, and neither the code nor the credential is in the store

### Requirement: Every action that ran is in the audit once
For every action that the hub runs it SHALL write one record to the audit: the time, the device that sent it, the name
of the action, its idempotency key and its outcome. A request that is sent again SHALL add no record, and a request
that was refused before it ran SHALL add none. The outcome of an action that did not finish SHALL stay open. A record
SHALL NOT hold the body of the request, a value of a setting, a title, a branch or any other content.

#### Scenario: The same action twice
- **WHEN** the same action is sent twice with the same key
- **THEN** the audit has one record for it, with the id of the device

#### Scenario: A body with content
- **WHEN** an action whose body holds a text has run
- **THEN** that text is in no file of the state folder

#### Scenario: Refused by the gate
- **WHEN** the command line, which has no `admin`, sends a change of a setting
- **THEN** the audit has no record for it

### Requirement: The hub holds its page in memory
The hub SHALL read the page of the dashboard of its own version once, when it starts, and SHALL serve it from memory
from then on. A hub whose version folder is removed while it runs SHALL go on serving the page.

#### Scenario: The version folder is gone
- **WHEN** a hub runs and the folder of its version is deleted
- **THEN** a browser still gets the page and its files from that hub

### Requirement: A hub without a page still runs
A hub that finds no page of its version at its start SHALL start all the same, SHALL write that to its log without a
path, and SHALL answer `/` as `hub-api` says for a hub without a page. Everything under `/api` SHALL work as with a page.
A page that has a link in it or in its place, or a file below `api/`, SHALL count as no page, and the hub SHALL read
nothing through that link.

#### Scenario: The page folder was deleted
- **WHEN** the page of a version is missing and its hub is started
- **THEN** the hub runs, its health is answered, its log has one line about the page, and `/` is answered with 503 and
  what to do

#### Scenario: A link that leads out of the version
- **WHEN** the folder of the page has a link to a folder or a file somewhere else, and the hub is started
- **THEN** the hub runs without a page, and what the link leads to is served under no path

#### Scenario: A file where the routes are
- **WHEN** the folder of the page has a file below `api/`, and the hub is started
- **THEN** the hub runs without a page, and that file is served under no path

### Requirement: The trial of a version tries the page
The trial of a hub before a switch (`--check`) SHALL fail when the page of that version is not as it was built, which
means that it or a file of it is missing, changed or added, when it counts as no page, and when it is not answered as
`hub-api` says. The message SHALL say what is wrong, and what to do in a checkout and in an install. The trial SHALL
read no file outside of its own version, and SHALL open no port.

#### Scenario: A version with half a page
- **WHEN** a version lacks a file that its page names, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

#### Scenario: A file that the page does not name
- **WHEN** a version lacks a font, an icon that only the manifest of the app names, or a notice, and it is tried
- **THEN** the trial fails, and the message names that file and says what to do

#### Scenario: No page at all
- **WHEN** a version has no folder with its page, or no `index.html` in it, and it is tried
- **THEN** the trial fails, and the message says so and what to do

#### Scenario: A version from before
- **WHEN** a version was installed before the build recorded the files of the page, and the user rolls back to it
- **THEN** its hub runs with its page

### Requirement: A demo hub has a place of its own
A hub that is started with `--demo` SHALL use the folder `demo` inside the state folder that the same copy would use
without it, also when `M_CONTROL_STATE_DIR` is set. Its port SHALL be 29642 for an installed version and 29643 for a
checkout, or the value of `M_CONTROL_DEMO_PORT`, with the same rules as `M_CONTROL_HUB_PORT`. A demo hub SHALL NOT read
`M_CONTROL_HUB_PORT`. A demo hub and the hub of the same copy SHALL run side by side.

#### Scenario: Side by side
- **WHEN** the hub of a copy runs, and `mctl hub start --demo` is run and later `mctl hub stop --demo`
- **THEN** both ran at the same time, and the first one goes on as the same process

#### Scenario: Nothing of the demo in the folder of the real hub
- **WHEN** a demo hub was started and stopped, with browsers signed in to it
- **THEN** the state folder of the real hub has the folder `demo`, and nothing else in it has changed

#### Scenario: The port of the real hub is set
- **WHEN** `M_CONTROL_HUB_PORT` is set and no hub runs, and a demo hub is started
- **THEN** the demo hub does not listen on that port

#### Scenario: The port of the demo is in use
- **WHEN** `M_CONTROL_DEMO_PORT` names a port that the real hub listens on, and a demo hub is started
- **THEN** no demo hub runs, the message names the port and `M_CONTROL_DEMO_PORT`, and the real hub goes on

### Requirement: A demo and a real hub never use the same state folder
A demo hub SHALL mark its state folder. A hub without `--demo` SHALL NOT start in a folder with that mark. A demo hub
SHALL NOT start in a folder that has a list of devices or a store and no mark. Neither SHALL change, move or delete
anything in the folder that it refuses, and the message SHALL say which kind of hub the folder belongs to. Only when a hub
of the other kind has come and gone in the middle of the start may lines be added to the log there.

#### Scenario: A real hub on the folder of a demo
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo, and `mctl hub start` is run
- **THEN** no hub runs, the exit code is 1, and the folder is as before

#### Scenario: A demo on the folder of a real hub
- **WHEN** the folder `demo` of a state folder leads to a folder with the state of a real hub, and
  `mctl hub start --demo` is run
- **THEN** no hub runs, the exit code is 1, and the folder is as before

#### Scenario: Both at once in a new folder
- **WHEN** a hub with `--demo` and one without it start at the same moment in the same empty folder
- **THEN** one of them runs, and the folder is marked only when that one is the demo

### Requirement: A demo hub shows made-up sessions, the same in every run
A demo hub SHALL put the sessions of one scene on its board when it runs, and nothing else SHALL put a session there.
The ids, the order and every text of a scene SHALL be the same in every run. A hub without `--demo` SHALL NOT have a
made-up session, whatever it is told.

#### Scenario: Two runs
- **WHEN** a demo hub is started twice with the scene `twenty`, and a client reads the snapshot each time
- **THEN** both snapshots have the same twenty ids in the same order, with the same texts

#### Scenario: It plays
- **WHEN** a client follows the stream of the scene `day` and nobody sets a frame
- **THEN** a session changes its status within ten seconds

### Requirement: A demo hub has a fixed list of scenes
The scenes SHALL be `day`, `one`, `twenty`, `empty`, `every-status`, `long-names` and `open-session`, and `day` SHALL be
shown when none is named. `every-status` SHALL have a session in every status of the contract. An unknown scene SHALL keep
the hub from starting, and the message SHALL list the scenes.

#### Scenario: Every status
- **WHEN** a client reads the snapshot of the scene `every-status`
- **THEN** each status of the contract is the status of at least one session

#### Scenario: The scene for an open session
- **WHEN** a client reads the snapshot of the scene `open-session`, and asks for the conversation of each session
- **THEN** every conversation that "A demo hub has made-up conversations" names is the one of at least one session

#### Scenario: A scene that does not exist
- **WHEN** a demo hub is started with a scene that is not in the list
- **THEN** no hub runs, and the message lists the scenes

### Requirement: A frame of a demo is set over the local channel
The local channel of a demo hub SHALL take a command that names a scene, and optionally a frame and a time. The board
SHALL then have exactly the sessions of that frame, with every time counted back from the given one, or from now. After
a command with a frame or a time, the hub SHALL change nothing by itself. A command with a scene, a frame or a time that
does not exist SHALL change nothing. A hub without `--demo` SHALL answer the
command as one that it does not know.

#### Scenario: Now this session waits
- **WHEN** a test sets frame 2 of `day` at a given time, while a client follows the stream
- **THEN** the client gets the changed sessions without waiting for a timer, their times are the same in every run,
  and no further message comes

#### Scenario: A real hub
- **WHEN** the same command is sent to a hub without `--demo`
- **THEN** it answers that it does not know the command, and its board is empty as before

### Requirement: A demo hub says that it is one
The status of a demo hub on the local channel SHALL say that it is a demo, and its log SHALL say so where it says that
the hub has started.

#### Scenario: The status
- **WHEN** `mctl` asks a demo hub for its status
- **THEN** the answer has `demo`, and the answer of a hub without `--demo` does not

### Requirement: The trial of a version tries the scenes
`--check` SHALL put every frame of every scene on a board in memory, and SHALL fail when the contract refuses one.

#### Scenario: A scene with a wrong session
- **WHEN** a version has a scene with a session that the contract refuses
- **THEN** `--check` exits with 1, and the installer does not switch to that version

### Requirement: The local channel lists the devices
Over the channel that only the user's own account can use, a running hub SHALL list the devices in its file: for each
its id, its kind, when it was added, when it was last here, how many streams it has open and whether it can be
removed. The list SHALL hold also an entry that this hub does not trust. It SHALL hold no
credential and nothing made from one. A hub that starts or stops SHALL give no list.

#### Scenario: Two browsers, one of them open
- **WHEN** two browsers have signed in, one has two streams open, and the list is asked for
- **THEN** it has three entries, the command line among them, and the one browser has two streams and the other none

#### Scenario: Reading the answer
- **WHEN** somebody reads the answer
- **THEN** neither a credential nor a digest is in it

### Requirement: A removed device is signed out at once
Over the same channel, a running hub SHALL remove one device by its id. In that moment it SHALL end every stream of
the device, and SHALL refuse its credential from then on, also for a stream that says who it is at that moment. It
SHALL NOT end the stream of another device, and SHALL leave an open one-time code as it is. The answer SHALL say how
many streams were ended. A device that the hub does not have SHALL be refused.

#### Scenario: Streams that are open
- **WHEN** a browser with two open streams is removed
- **THEN** both are closed, and a new stream with the same credential is refused

#### Scenario: Streams that begin at that moment
- **WHEN** forty connections say who they are with the credential of one browser while that browser is removed
- **THEN** after the answer to the removal none of them is open

#### Scenario: A sign-in at the same moment
- **WHEN** a browser is removed while the sign-in of another one is being saved
- **THEN** both have happened: the first is not in the file and is refused, and the second is signed in

#### Scenario: Another browser
- **WHEN** one of two browsers is removed
- **THEN** the stream of the other one goes on

### Requirement: The command line cannot be removed
The hub SHALL refuse to remove the device of the command line, and SHALL say that this is the reason. The command line is the
entry that says so and has no digest, because its credential is in no file. An entry that says so and has a digest
SHALL be a device like any other: listed as one that can be removed, and removed on request. The command line SHALL have
an entry of its own next to it.

#### Scenario: The id of the command line
- **WHEN** the removal names the device of the command line
- **THEN** it is refused, the file is as it was, and `mctl` gets its credential as before

#### Scenario: An entry that calls itself the command line
- **WHEN** the file has an entry that calls itself the command line and has a digest, and that one is removed
- **THEN** the credential of that entry is refused from then on, and the command line is in the list and works as before

### Requirement: A removal lasts
A device that was removed SHALL NOT be in `devices.json`, so that its credential is refused after a restart, after an
update, and by an older version that reads the same file. An answer that the file is written SHALL be given only when it
is.

#### Scenario: After a restart
- **WHEN** a browser is removed, and the hub is stopped and started
- **THEN** the credential of that browser is refused

#### Scenario: An older hub
- **WHEN** a browser is removed, and a hub of an older version is started on the same state folder
- **THEN** the credential of that browser is refused, and the other browsers are known

### Requirement: A removal counts also when the file cannot be written
When `devices.json` cannot be written, a removed device SHALL be signed out all the same for as long as this hub runs, and
the answer SHALL say that the file was not written and why. The hub SHALL try again until it is written, and once more
when it stops. Its list SHALL say how many removals are not written yet.

#### Scenario: The file cannot be written
- **WHEN** a browser is removed while `devices.json` cannot be replaced
- **THEN** its streams are closed and its credential is refused, the answer says that the file was not written, and
  the file still has the device

#### Scenario: The hub stops before a minute is over
- **WHEN** the file can be replaced again, and the hub is stopped right after that
- **THEN** the next hub does not know the device

#### Scenario: The file can be written again
- **WHEN** the file can be replaced again, and a minute has gone by
- **THEN** the device is not in the file, and the list does not say any more that a removal is not written

### Requirement: The hub notes when a device was last here
The hub SHALL keep for each device when it last had a stream, in `devices.json`, to the hour and with the right day of
this machine. It SHALL write that when a stream of the device begins or ends and while one is open, but for one device not
more often than once an hour, and once more when a new day has begun. A
time that cannot be written SHALL change nothing else, and a stop SHALL NOT wait for it.

#### Scenario: A browser that stays connected
- **WHEN** a browser has had one stream open for a day
- **THEN** the list says that it was last here within the last two hours

#### Scenario: Around midnight
- **WHEN** a browser had a stream at 23:30 and has one again at ten past midnight, or still has it then, and it ends
- **THEN** the list says that it was last here on the new day

#### Scenario: Browsers that connect again all day
- **WHEN** five browsers lose their stream and open it again, each of them a hundred times within one hour of
  the same day
- **THEN** the file is written five times at most for that

### Requirement: Never here is not the same as not known
The list SHALL tell a device that never had a stream apart from one of which that is not known, such as one whose entry is
from before it was noted. An older hub SHALL keep in the file what a newer one has noted.

#### Scenario: A tab that was closed during its sign-in
- **WHEN** a code was traded for a credential, and no stream was ever opened with it
- **THEN** the list says that this device was never here

#### Scenario: An entry from before
- **WHEN** the file has a device from a version that noted nothing
- **THEN** the list says that it is not known when it was last here, and not that it never was

### Requirement: The hub records which device was removed
For every device that is removed the hub SHALL write one record to the audit, with the time, the id of the device, its
kind, its place and its scopes, and one line to its log with the id. A record that cannot be written SHALL NOT undo
the removal.

#### Scenario: A removal
- **WHEN** a browser is removed
- **THEN** the audit has one record of a removal for that device, next to the one of its sign-in

### Requirement: A removal takes every entry with its id
When several entries of `devices.json` have the id that is removed, the hub SHALL remove all of them but the command line, and
no entry with another id. It SHALL end the streams of what it removed, and no stream that the credential of the command
line has opened.

#### Scenario: Two browsers with one id
- **WHEN** two browsers in the file have the same id, and that id is removed
- **THEN** the credentials of both are refused, and every other device is in the file as before

#### Scenario: A browser with the id of the command line
- **WHEN** a browser in the file has the id of the command line, and that id is removed
- **THEN** the credential of the browser is refused, and the command line is still in the list and works

#### Scenario: A stream of the command line
- **WHEN** a browser in the file has the id of the command line, each of the two has a stream, and that id is removed
- **THEN** the stream of the browser is closed, the one of the command line goes on, and the answer counts one stream

### Requirement: A real hub shows the sessions that it reads
A hub without `--demo` SHALL read the sessions of Claude Code of this machine as `claude-sessions` says, from its
start on and without needing any setting, and SHALL put every session that is read on its board. A demo hub SHALL NOT
read the config, a session file, look at a process of a session, or start a helper for that, whatever its environment
says. The hub SHALL start and serve its clients also when no session can be read.

#### Scenario: A session starts
- **WHEN** `claude` is started in a terminal while a real hub runs
- **THEN** a client of the stream gets the session within about two seconds

#### Scenario: A demo hub next to real sessions
- **WHEN** a demo hub is started while sessions of Claude Code run on the machine
- **THEN** its board has only the made-up sessions of its scene, and it has started no other program

#### Scenario: Nothing to read
- **WHEN** a real hub is started on a machine where the folder of Claude Code cannot be read
- **THEN** the hub runs, its board has no session, and its log says once that the reading failed

### Requirement: A session that is read stays on this machine
A session that the hub reads SHALL have the sensitivity `local-only`, until something lets the user say otherwise.

#### Scenario: A browser on this machine
- **WHEN** a browser of this machine that is signed in follows the stream
- **THEN** it gets every session that is read, with its project and its title

#### Scenario: A device elsewhere
- **WHEN** a device that is not of this machine follows the stream
- **THEN** it gets no session that was read, no count of them and no number for them

### Requirement: A change is told at once, and a reading time alone is held back
The hub SHALL tell a session to the clients right after the read in which anything of it but the time of its reading
changed. While nothing else changes, it SHALL tell a new reading time of a session at most once in 5 seconds. A
reading time that is told SHALL never be later than the reading that it is about.

#### Scenario: A status changes
- **WHEN** a read finds a session with another status than before
- **THEN** the clients are told right after that read, with the time of that read

#### Scenario: Nothing changes
- **WHEN** twenty sessions are read every second for an hour and nothing but their reading times changes
- **THEN** each client gets at most 14,400 messages about them in that hour after the first one of each, and no
  reading time that it has is more than 6 seconds older than the last good reading

### Requirement: A session gets old without a read
The hub SHALL look at what its sessions are at least once a second, also when no read ends, so that a session whose
reading is too old is told as `stale` within about a second of becoming so.

#### Scenario: The folder cannot be read any more
- **WHEN** reads fail for longer than a reading is current
- **THEN** every session is `stale` for the clients, with its last status, about a second after that time

### Requirement: An ended session is shown for five minutes
A session that has ended SHALL stay on the board as `ended` for 5 minutes, and SHALL then be gone for the clients. It
SHALL NOT come back while its file is still there and its process id is free. A session that never showed anything
but `starting`, or `stale` after that, SHALL be gone at once when it ends. After a start of the hub, no session that ended before it SHALL be
shown.

#### Scenario: A closed terminal
- **WHEN** the session of a terminal ends
- **THEN** the clients get it as `ended` first, and as gone 5 minutes later

#### Scenario: A forced end leaves the file
- **WHEN** a session was killed, its file stays, and the 5 minutes have passed
- **THEN** the session is gone and does not come back

#### Scenario: The desktop app starts
- **WHEN** the desktop app writes a session file without a status, removes it after 15 seconds, and writes another one
  for another process
- **THEN** the first session is `starting` and then gone, without ever being `ended` on the board, and the second one
  is shown

#### Scenario: A session that could never be read ends
- **WHEN** a session that only ever was `unknown` ends
- **THEN** the clients get it as `ended`, and as gone 5 minutes later

#### Scenario: The hub is started again
- **WHEN** a session ended two minutes ago and the hub is stopped and started
- **THEN** the new hub does not show that session

### Requirement: One session that cannot be shown costs only itself
The hub SHALL take a session off its board only when the reading of sessions put it there. A session that the
contract refuses SHALL NOT be shown, the log SHALL say so once with its process id, and every other session of that
read SHALL be shown.

#### Scenario: One of three is refused
- **WHEN** a read gives three sessions and the contract refuses one of them
- **THEN** the clients get the other two, and the log has one line with the process id of the third

### Requirement: What goes wrong with reading is in the log, without content
When reading the sessions fails, when a single session file cannot be used, and when start times cannot be read, the
log SHALL say so with the kind of the fault as a word, and a process id where the fault is about one session. It SHALL
say a fault when it begins and not again with every read. It SHALL hold no path, no name of a folder, no text of a
file, no title, and no message of an error. No client SHALL get a word of such a fault.

#### Scenario: A file with a broken content
- **WHEN** a session file is no JSON for a minute
- **THEN** the log has one line about it, with its process id, and nothing of the file

#### Scenario: The same fault for an hour
- **WHEN** the folder cannot be read for an hour
- **THEN** the log has one line about that, not one for each read

### Requirement: Whatever the hub started ends with it
A program that the hub starts to read sessions SHALL end when the hub ends, in whatever way that is: a stop, a fault,
or a process that is ended from outside without a chance to do anything. A stop SHALL NOT wait for such a program, and
SHALL still take at most 5 seconds in all. The timers of the reading SHALL NOT keep a hub alive that stops.

#### Scenario: A stop
- **WHEN** a hub on Windows that reads start times is stopped with `mctl hub stop`
- **THEN** the hub ends as fast as one that started none, and its helper is gone within some seconds

#### Scenario: The hub is killed
- **WHEN** the process of that hub is ended by force
- **THEN** its helper ends by itself within some seconds, and none is left behind

#### Scenario: A hub that is replaced
- **WHEN** an update replaces a hub that runs
- **THEN** the helper of the old hub is gone, and the new hub has one of its own

### Requirement: The trial of a version tries the reading of sessions
`--check` SHALL run two reads of made-up session files and of one made-up log that exist only in memory through
everything that a real hub runs for a session, and SHALL fail when a session does not reach a client of this machine
as `hub-api` says, when the session with the log is not `done` after the second read, or when the reader is refused. It
SHALL read no session file, no log and no folder of an agent, look at no process, and start no program.

#### Scenario: A version whose reader is broken
- **WHEN** a version is tried whose reader gives nothing that the contract accepts
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A version that cannot read the end of a log
- **WHEN** a version is tried whose reader finds no end of a turn in the made-up log
- **THEN** `--check` exits with 1, and the installer does not switch to that version

#### Scenario: A trial next to real sessions
- **WHEN** a version is tried while sessions of Claude Code run on the machine
- **THEN** the trial reads none of them and starts no PowerShell

### Requirement: The shared settings survive a restart
The hub SHALL keep every setting that somebody changed in its store, and SHALL have it again after a restart, after a
crash and after the computer was turned off. A change SHALL be in the store before any client is told of it. A setting
that nobody changed SHALL have its default, and a start SHALL write nothing for it.

#### Scenario: After a restart
- **WHEN** a browser sets the takeover limit to 45, and the hub is stopped and started
- **THEN** the snapshot of every device has the takeover limit 45

#### Scenario: Killed right after a change
- **WHEN** a client got the message that the alert limit is 15, the process of the hub is killed, and the hub is started
- **THEN** the alert limit is 15

### Requirement: A change of the settings is kept in full or not at all
With every change the hub SHALL keep both limits as they are after it, also the one that the request does not name, and
in full or not at all. So after a restart the limits SHALL be the ones that the screens showed. When a change cannot be written, the hub SHALL
answer with a fault, the settings SHALL stay as they were, and no client SHALL be told of a change.

#### Scenario: Two limits in one request
- **WHEN** the hub is killed while it writes a change of both limits, and is started again
- **THEN** it has both new limits or both old ones

#### Scenario: Another program holds the store
- **WHEN** another program holds the store for longer than the hub waits, and a browser sends a change
- **THEN** the answer is 500 with `INTERNAL` and says that nothing was done, no stream gets a message, and the same
  request works when the store is free again

#### Scenario: The settings cannot be written
- **WHEN** the action has begun and the settings cannot be written
- **THEN** the answer is 500 with `INTERNAL`, no stream gets a message, and the settings are as before, also after a
  restart

#### Scenario: The alert limit after two values that crossed
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20, so that the hub says 10 and 30, a browser sets
  the alert limit to 15, and the hub is started again
- **THEN** it says 15 and 30

#### Scenario: The takeover limit after two values that crossed
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20, so that the hub says 10 and 30, a browser sets
  the takeover limit to 60, and the hub is started again
- **THEN** it says 10 and 60

#### Scenario: Another default in a later version
- **WHEN** a browser sets the alert limit to 15 while the takeover limit is the default of 30, and a version with
  another default for the takeover limit is started
- **THEN** it says 15 and 30

### Requirement: The audit says what an action was about
The record of an action SHALL say what the action was about: the names of the fields that the request has, as the
contract knows them, without the key and never with a value. For a change of the settings these are the names of the
settings that the request names. It SHALL be written before the action runs.

#### Scenario: A changed limit
- **WHEN** a browser sets the alert limit to 15
- **THEN** the audit has one record with the id of that browser and the name of the alert limit, and not the value

#### Scenario: Killed while it ran
- **WHEN** the hub is killed while a change of the takeover limit runs
- **THEN** the record names the takeover limit, and its outcome is open

### Requirement: Settings of another version do no harm
The hub SHALL leave alone a setting in its store that it does not know, and SHALL still find its own. For a value that
it cannot use, because it is not what the contract allows or because the two limits would cross, it SHALL use the
default, SHALL NOT write anything back before somebody changes a limit, and SHALL name the setting, without its value,
in its log. The change of the
layout that brings the settings SHALL only add, so that an older hub goes on with the store.

#### Scenario: A rollback
- **WHEN** a hub with the settings has changed the store, a limit was changed, and an older hub without them is started
- **THEN** it runs, and after going forward again the limit is as it was changed

#### Scenario: A setting of a newer version
- **WHEN** the store has a setting that this hub does not know, next to a takeover limit of 45
- **THEN** the hub says 45, and the other setting is still in the store after a change of a limit

#### Scenario: A value that this hub cannot use
- **WHEN** the store has a takeover limit of 5000
- **THEN** the hub says 30, the store still has 5000, and the log names the takeover limit and no number

#### Scenario: Two values that cross
- **WHEN** the store has an alert limit of 40 and a takeover limit of 20
- **THEN** the hub says 10 and 30

#### Scenario: A replaced store
- **WHEN** the hub replaced a damaged store at its start
- **THEN** it says 10 and 30, and the notice of the replaced store is told as before

### Requirement: The trial of a version tries a change of a setting
The trial of a hub before a switch (`--check`) SHALL write and read a setting in its store in memory, and SHALL try, in
memory, that a browser can change a limit, that the command line is refused, and that another browser hears of the
change. It SHALL fail when one of them fails.

#### Scenario: A version whose route is missing
- **WHEN** a version does not answer the change of a setting, and the installer tries it
- **THEN** the trial fails, and the version in use and its hub stay as they are

### Requirement: A demo hub has settings of its own
A demo hub SHALL keep its settings in the store of its own state folder, by the same rules as a real hub. A change in
a demo SHALL NOT change the settings of the real hub, and the other way round.

#### Scenario: Changed in a demo
- **WHEN** the takeover limit is set to 60 in a demo hub, and the real hub of the same account is asked
- **THEN** the real hub says what it said before

### Requirement: The hub takes the profiles from the user config at its start
A real hub SHALL read the profiles of the agents from the user config once, at its start, so a change of them counts
from the next start. It SHALL NOT write the config. Without a config file, and without profiles in it, it SHALL read
the one folder of a version without profiles, and nothing SHALL say that something is wrong.

#### Scenario: No config
- **WHEN** a real hub is started for a user who has no config file
- **THEN** it reads one folder, as before, and nothing says that something is wrong

#### Scenario: A profile is added while the hub runs
- **WHEN** the user adds a profile to the config of a hub that runs
- **THEN** its sessions are shown after the hub was started again, and not before

### Requirement: A config that cannot be used does not stop the hub
When the user config cannot be opened, is no JSON object or has another `configVersion`, or when a list of profiles in
it breaks a rule, the hub SHALL start, and SHALL read each agent whose list cannot be used as without one. A mistake in
another section SHALL be no reason for that.

#### Scenario: A comma too many
- **WHEN** the user config is no valid JSON, and a real hub is started
- **THEN** the hub runs, the sessions of the one folder of before are shown, and the first message of a stream says
  that the config was not used

#### Scenario: One wrong entry
- **WHEN** one of three entries has a relative path
- **THEN** none of the three counts, and the same is said

#### Scenario: A mistake in the part of the tools
- **WHEN** `runtimes` is a text, and the list of profiles is right
- **THEN** every profile is read, and the hub says nothing of it

#### Scenario: After it is mended
- **WHEN** the user mends the config and starts the hub again
- **THEN** every profile is read, and nothing is said any more

### Requirement: The hub says for as long as it runs that it could not use the config
A hub that could not use the config SHALL say so in its log, in its answer to a question for its status, and in the
first message of every event stream of a device with `admin`. What it says SHALL hold no path, no label and no other
value of the config.

#### Scenario: A secret in a broken file
- **WHEN** the user config is no valid JSON because a token in it has no quotes, and a real hub is started
- **THEN** nothing that the hub says, answers or logs has a part of the token, of a path or of a label

### Requirement: The log names a profile by its place in the list
A line of the log about a profile SHALL name it by the agent and the number of its entry in the config, and the usual
folder by the agent alone. The log SHALL say at the start, for each profile, where its folder is from, as one of a
fixed list of words. It SHALL hold no label and no path of a profile.

#### Scenario: The second folder fails
- **WHEN** the folder of the second entry cannot be read
- **THEN** the log has one line about that with the number 2, and neither the label nor the path of the entry

### Requirement: The hub reads a conversation for a request and keeps nothing of it
The hub SHALL read the text of a conversation only to answer a request for it, and SHALL keep no entry and no text of
it after the answer, in memory or in a file. No text of a conversation, no input and no name of a tool SHALL be in the
log of the hub, the store, the audit, the file of devices, a message of the stream, the message of an error, or an
answer to a device that may not get it. Such a request SHALL be no action.

#### Scenario: A marked text in every field of a log
- **WHEN** every text, every key and the credential field of the log of a session hold a marked text, and a browser on
  this machine with `content` has read that conversation
- **THEN** the marked text is in the answer to that browser, and in no file of the state folder, in no line of the log of
  the hub, in no message of any stream, and in no answer to a browser without `content`, to one elsewhere or to `mctl`

#### Scenario: A reader that fails with the text in its error
- **WHEN** reading a conversation fails with an error whose message and path hold the marked text
- **THEN** the answer says that it could not be read this time, and the log has one line with a word of a fixed list, the
  name of the source and a process id

#### Scenario: An answer that the contract refuses
- **WHEN** something that was read is not valid for the contract, and it is no entry
- **THEN** the client gets `INTERNAL` without a word of what was read, and the log names the route and the place in the
  code

### Requirement: An entry that the contract refuses costs only itself
The hub SHALL leave an entry of a conversation that the contract refuses out of the answer, and SHALL give every other
one. For each such answer the log of the hub SHALL have one line: how many were left out, and of the first one the
field of the contract and what is wrong with it. It SHALL have no word of the entry.

#### Scenario: One entry without its text
- **WHEN** one of two hundred entries that were read has an empty text, which the contract refuses
- **THEN** the client gets the other 199, and the log of the hub has one line that names the field `text`

### Requirement: A conversation that cannot be read is in the log once
For a conversation that cannot be read the log of the hub SHALL get one line for each session and each word of the
list, however often it is asked for.

#### Scenario: A view that asks for an hour
- **WHEN** a view asks a thousand times for a conversation whose log cannot be opened
- **THEN** the log of the hub has one line about it

### Requirement: A view of a conversation never holds up the reading of sessions
The hub SHALL have at most one read of a conversation open at a time, for all devices and sessions together. Four more
requests SHALL wait, and a further one SHALL hear at once that it could not be read this time. A request SHALL be
answered within two seconds; while its read has not returned, no other SHALL be opened. Meanwhile the sessions SHALL be
read and told as before. The hub SHALL give its thread back after every 256 kB that it parsed.

#### Scenario: A log that hangs
- **WHEN** the read of a conversation never returns
- **THEN** its request is answered after two seconds, every later request for a conversation is answered at once, and
  the sessions of the same profile are still read every second and their changes told

#### Scenario: Five at once
- **WHEN** five devices ask for five conversations in the same moment
- **THEN** never more than one log is open for them

#### Scenario: Slices
- **WHEN** a request parses 2 MB of lines
- **THEN** the hub gives its thread back at least seven times while it does

### Requirement: A demo hub has made-up conversations
A demo hub SHALL answer a request for a conversation from conversations that are made up in its code, through the same
route, limits and cleaning of text as a real hub, and SHALL read no log. They SHALL be the same in every run and name
nothing real. Among them SHALL be: a question and a permission, each with and without its call; several open calls; a
very long answer; more entries than one answer holds; a failed turn; none; and hostile text.

#### Scenario: A demo next to real sessions
- **WHEN** a demo hub is asked for a conversation while sessions of Claude Code run on the machine
- **THEN** no log and no folder of an agent is opened

#### Scenario: The hostile one
- **WHEN** the page of a demo hub shows the conversation with hostile text
- **THEN** the browser asks no other host for anything, reports nothing against the content policy, and the page has no
  element that the text named

#### Scenario: A new step
- **WHEN** a frame of the scene is set in which a session has called one more tool
- **THEN** the next answer for what is newer has that call, and no timer of the hub added it

### Requirement: The trial of a version tries a conversation
`--check` SHALL read the conversation of one made-up session from a made-up log that exists only in memory, through
everything that a real hub runs for the route, and SHALL fail when a browser of this machine with `content` does not
get its entries as `hub-api` says, or when the command line gets any. It SHALL open no log and no folder of an agent.

#### Scenario: A version whose conversation reader is broken
- **WHEN** a version is tried whose reader gives no entry for the made-up log
- **THEN** `--check` exits with 1, and the installer does not switch to that version

### Requirement: The hub finds the window of a session by its process
To show where a session runs, the hub SHALL begin at the process of that session, checked by its start time, and
SHALL go to its parents until one has a window. A parent SHALL count only when it was started before its child. A
session whose process is not verified, and a process without such a parent, SHALL give `not-found`. The hub SHALL
NOT choose a window by a title, and SHALL NOT choose a tab.

#### Scenario: A process id that was used again
- **WHEN** the parent of the process of a session has ended, and a younger process with a window has its id now
- **THEN** the outcome is `not-found`, and the window of that process stays where it is

#### Scenario: A session without a start time
- **WHEN** the process of a session could not be verified
- **THEN** the outcome is `not-found`, and no window is brought to the front

### Requirement: The hub asks the system with one documented call, and its own code sends no input
The hub SHALL ask the system to bring a window to the front with the window pattern of UI Automation, for the state
that the window has. m-control's own code SHALL NOT send a key or any other input, attach to the input of another
program, or change a setting of the system. The library of the system behind that call sends one reserved key from the
helper, and the documentation of m-control SHALL say that the process that sends it is one of m-control.

#### Scenario: A maximised window
- **WHEN** the window of a session is maximised and behind another one
- **THEN** it comes to the front, and is still maximised

#### Scenario: A minimised window
- **WHEN** the window of a session is minimised
- **THEN** it comes to the front as a normal window

#### Scenario: The system says no
- **WHEN** the system does not bring the window to the front
- **THEN** m-control tries nothing else, the window in front keeps the keyboard, and the outcome is `behind`

### Requirement: The folder of a session never leaves the hub
The hub SHALL read the folder of a session only to answer a request to open it, and SHALL keep it nowhere after the
answer. No folder and no part of one SHALL be in the log of the hub, the store, the audit, the file of devices, a
message of the stream, the message of an error or an answer.

#### Scenario: A marked folder
- **WHEN** a session runs in a folder with a marked text in its name, and both actions have run for it
- **THEN** no file of the state folder and no message that a client got has that text

### Requirement: Only a folder on a fixed disk of this machine is opened
The hub SHALL start the file manager only for a path that is absolute, has no control character, is on a fixed disk
of this machine, and is a folder that is there. This SHALL be checked right before the start, by a program that can
be ended, and never by a read of the hub itself. A path on a network, also under a drive letter, SHALL give
`not-local`. A file, a path that is gone and a session whose folder is not known SHALL give `no-folder`. Nothing
SHALL be started then.

#### Scenario: A drive letter of a network
- **WHEN** the folder of a session is on a drive letter that is mapped to a network
- **THEN** the outcome is `not-local`, and no program is started

#### Scenario: A file in the place of the folder
- **WHEN** the path of the folder of a session names a file that a system would run
- **THEN** the outcome is `no-folder`, and the file is not run

#### Scenario: A folder that was removed
- **WHEN** the folder of a session is not there any more
- **THEN** the outcome is `no-folder`, and no window opens

### Requirement: No part of the name of a folder is run
The hub SHALL hand the folder to the file manager as one argument, and SHALL NOT start anything through a shell. The
folder SHALL NOT be on the command line of the helper. No part of its name SHALL be run, or read as an option.

#### Scenario: A folder with the name of a command
- **WHEN** the folder of a session has a space, a comma, an `&` and a `;` in its name
- **THEN** the file manager opens that folder, and nothing else is started

#### Scenario: Who can read command lines
- **WHEN** the helper for a folder runs
- **THEN** its command line has no part of the folder

### Requirement: One of these actions runs at a time, with a limit
The hub SHALL run one of the two actions at a time, and SHALL end a helper that has not answered after 10 seconds,
with `late`: the window can have come before that, so the hub SHALL NOT say that it failed. A stop of the hub SHALL NOT wait for it, and no helper SHALL be left behind by a hub that ends.

#### Scenario: A helper that hangs
- **WHEN** the helper that looks for a window does not answer
- **THEN** the outcome is `late` after 10 seconds, the helper is gone, and the tiles went on changing meanwhile

### Requirement: What these actions did is in the log, without content
The log of the hub SHALL have one line for each of these actions that ran: which of the two, the outcome, the word
for the program, the process id and how long it took. It SHALL have no folder, no title and no id of a session.

#### Scenario: A line of the log
- **WHEN** the action for the window has run
- **THEN** the log has its outcome and its time in milliseconds, and no title of a window

### Requirement: A demo hub starts nothing for these actions
A demo hub SHALL answer both actions with `demo`, and SHALL start no program and look at no process for them.

#### Scenario: A tap in a demo
- **WHEN** a browser sends the action for the folder to a demo hub
- **THEN** the outcome is `demo`, and no program was started

### Requirement: A system without a way says so
On a system where the hub cannot do this, as on Linux, both actions SHALL answer `not-here` and start nothing.

#### Scenario: Linux
- **WHEN** a browser sends either action to a hub on Linux
- **THEN** the outcome is `not-here`, and no program is started

### Requirement: The trial of a version tries these actions
The trial of a version SHALL run both actions with a made-up helper and a made-up start of a program, and SHALL start
no program, look at no process and open no folder.

#### Scenario: The trial
- **WHEN** the installer tries a version
- **THEN** both actions have answered in it, and no window moved

### Requirement: The local channel hands out the credential of the hooks
Over the channel that only the user's own account can use, a running hub SHALL hand out one credential for hooks,
with its port, and SHALL hand it out in no other way. That credential SHALL have the scope `ingest` alone and the place
`this-machine`, SHALL be valid until that hub stops, and SHALL be in no file. A hub that starts or stops SHALL hand out
none. A hub that does not know the command SHALL answer as for any unknown command.

#### Scenario: A hook asks
- **WHEN** a program asks a running hub for the credential of the hooks, and sends a hook event with it
- **THEN** the event is taken

#### Scenario: After a restart
- **WHEN** the hub is stopped and started, and an event carries the credential from before
- **THEN** the answer is 401

#### Scenario: Another user
- **WHEN** another user of the machine, who is no administrator, asks the channel for the credential of the hooks
- **THEN** that user gets none

#### Scenario: The state folder
- **WHEN** hooks have sent events for a day
- **THEN** no file of the state folder holds that credential or a digest of it

### Requirement: The hub counts the trials of the program for hooks
The answer to `status` on the local channel SHALL have the number of events with the harness `test` that this hub got.
Such an event SHALL do nothing else. A demo hub SHALL NOT have that number.

#### Scenario: A trial
- **WHEN** the program for hooks reports an event with the harness `test`
- **THEN** the number is one more, and no session changes

### Requirement: A hook event leaves nothing on disk
The hub SHALL keep what a hook event says in memory only, and SHALL forget it when it stops. The log SHALL say of hook
events only how many it could not use, with a word from a list, and at most once a minute. It SHALL NOT hold the name
of an event, an id of a session or any other word that was sent.

#### Scenario: An event with an unknown name
- **WHEN** a thousand events with a name that the hub does not know arrive in a minute
- **THEN** the log has one line about them, with a number, and not the name

#### Scenario: A restart
- **WHEN** a session waits only by the word of a hook, and the hub is stopped and started
- **THEN** the session is shown as its files say

### Requirement: A flood of hook events does not stop the hub
The hub SHALL hold at most 100 events that no session belongs to yet, and each for at most 5 seconds. An event beyond
that SHALL be dropped and counted. Events that arrive right after each other SHALL be one change for the clients of
the hub.

#### Scenario: Ten thousand events for sessions that do not exist
- **WHEN** a program with the credential of the hooks sends ten thousand events for ids that no session has
- **THEN** the hub goes on answering its other clients, and a minute later it holds none of them

### Requirement: A demo hub takes no hook event
A demo hub SHALL hand out no credential for hooks, and SHALL answer the command as one that it does not know. No
session of a demo SHALL change by a hook event.

#### Scenario: A hook event for a demo hub
- **WHEN** a program sends a hook event to the port of a demo hub
- **THEN** the answer is 401, and the board of the demo is unchanged

### Requirement: The trial of a version tries a hook event
The trial that the installer runs before it switches to a version SHALL check one made-up hook event against one
made-up session, in memory: without a port, without the channel and without a file.

#### Scenario: A version whose hook events are broken
- **WHEN** the installer tries a version in which a hook event is not taken
- **THEN** the trial fails, and the installed version stays
