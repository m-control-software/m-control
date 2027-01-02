# Command line

## Purpose
The commands of `mctl` as people and scripts use them: what they accept, what they print where, and how they
exit. Scripts and macros depend on the exit codes and on the output of `--json`.

## Requirements

### Requirement: Help
`mctl` without arguments, `mctl --help` and `mctl -h` SHALL print the usage with the commands `init`, `list`, `run`,
`doctor`, `hub`, `autostart` and `rollback` and the option `--version`, and exit with 0.

#### Scenario: No arguments
- **WHEN** the user runs `mctl`
- **THEN** the usage is printed and the exit code is 0

### Requirement: Unknown commands fail
`mctl` SHALL answer a first argument that is no command and no option of its own with a message on standard
error and exit code 1.

#### Scenario: A command that does not exist
- **WHEN** the user runs `mctl lst`
- **THEN** a message on standard error says that the command is unknown, and the exit code is 1

### Requirement: The version says which copy answers
`mctl --version` and `mctl -v` SHALL print the version on the first line and the folder it runs from on the
second, and exit with 0. They SHALL say whether that is an installed version or a checkout. The version of an
installed one includes the commit it was made from; that of a checkout ends in `-dev`.

#### Scenario: Installed
- **WHEN** version 0.3.0 was installed from the commit `1a2b3c4` and the user runs `mctl --version`
- **THEN** the first line is `mctl 0.3.0-1a2b3c4`, and the second names the folder of that version

#### Scenario: In a checkout
- **WHEN** the user runs the `mctl` that was built in a checkout
- **THEN** the version ends in `-dev`, and the second line names the checkout

### Requirement: rollback belongs to the installed mctl
`mctl rollback` SHALL make the version that was installed before the current one again (see `installation`), and
exit with 0. It SHALL work when the current version does not start. It takes no arguments: with one, and in an
`mctl` that was not started through the installed command, it SHALL change nothing and exit with 1.

#### Scenario: The new version does not start
- **WHEN** a file of the current version is missing, so that `mctl list` fails, and the user runs `mctl rollback`
- **THEN** the previous version is the current one, and `mctl list` works

#### Scenario: An argument
- **WHEN** the user runs `mctl rollback --help`
- **THEN** nothing is changed, and the exit code is 1

#### Scenario: From a checkout
- **WHEN** the user runs `rollback` with the `mctl` of a checkout
- **THEN** the message names the command to use instead, and the exit code is 1

### Requirement: init creates the user config once
`mctl init` SHALL create the user config with the current `configVersion`, no tool sections and an empty
`paths.toolsRoots`, also in a checkout: the tools that belong to `mctl` need no entry. It SHALL NOT change a
file that exists. The exit code is 0 in both cases.

#### Scenario: First use
- **WHEN** there is no user config and the user runs `mctl init`
- **THEN** a user config exists that `mctl` accepts, and `mctl list` shows the tools that belong to `mctl`

#### Scenario: The config exists
- **WHEN** the user runs `mctl init` again
- **THEN** the file is unchanged and the exit code is 0

### Requirement: list shows the tools
`mctl list` SHALL print the id, version, runtime and description of every tool, sorted by id, and exit with
0, also when it finds no tool. It SHALL work without a user config. Tools that are skipped SHALL be reported
on standard error. With a config that is not valid, it SHALL go on without it and say on standard error what is
wrong with it and that the tools roots from the config are not included.

#### Scenario: Without a config
- **WHEN** there is no user config and `M_CONTROL_TOOLS_ROOT` names a root with two tools
- **THEN** both are listed in the order of their ids

#### Scenario: No tools
- **WHEN** no root has a tool
- **THEN** `mctl` says so, names the roots it searched, and exits with 0

#### Scenario: The config is not valid
- **WHEN** the config is not valid JSON and the user runs `mctl list`
- **THEN** the tools that belong to `mctl` are listed, and the exit code is 0
- **AND** standard error names the config and says that its tools roots are not included

### Requirement: run starts one tool by its id
`mctl run` SHALL take the id of the tool as its first argument. Without an id, with an id that no tool has,
without a user config or with one that is not valid, it SHALL start nothing, say why on standard error and
exit with 1.

#### Scenario: An unknown id
- **WHEN** the user runs `mctl run nope` and no tool has that id
- **THEN** the message names the available tools, and the exit code is 1

#### Scenario: An option before the id
- **WHEN** the user runs `mctl run --json echo`
- **THEN** `--json` is taken for the id, and the exit code is 1

#### Scenario: No config
- **WHEN** there is no user config
- **THEN** the message points to `mctl init`, and the exit code is 1

### Requirement: Pairs become the input
Every argument `key=value` after the id SHALL become an entry of the tool's input, split at the first `=`.
Values SHALL be strings. When a key is given twice, the last one counts.

#### Scenario: Values stay strings
- **WHEN** the user runs `mctl run echo count=2 query=a=b empty=`
- **THEN** the input is `{"count":"2","query":"a=b","empty":""}`

### Requirement: Other arguments of run are ignored
An argument of `mctl run` that starts with `--` SHALL NOT reach the tool, also in the form `--key=value`. One
that `mctl` does not know, and a word without `=`, SHALL be ignored without a message.

#### Scenario: A flag and a word
- **WHEN** the user runs `mctl run echo --check --mode=fast now a=1`
- **THEN** the tool runs with the input `{"a":"1"}`, and nothing is said about the other arguments

### Requirement: run prints events for people
Without `--json`, `mctl run` SHALL print the start, `log` events of level `info`, and the result with its
payload to standard output. `log` events of level `warn` and `error`, and `error` events with their code,
SHALL go to standard error. `log` events of level `debug` SHALL NOT be shown.

#### Scenario: One message of each level
- **WHEN** a tool logs a message of each level and then sends a `result`
- **THEN** the `info` message and the result are on standard output
- **AND** the `warn` and `error` messages are on standard error
- **AND** the `debug` message is not shown

### Requirement: run with --json prints the events for scripts
With `--json` anywhere after the id, `mctl run` SHALL print every event of the run to standard output, one
JSON object per line, with nothing left out and nothing else in between. This SHALL include the `error`
events that `mctl` adds itself.

#### Scenario: Piped to a script
- **WHEN** a tool sends a `debug` message and crashes, and the user runs it with `--json`
- **THEN** every line on standard output is a JSON object
- **AND** the `debug` message and the `error` with the code `TOOL_CRASH` are among them

### Requirement: The exit code of run
For a tool whose events follow `tool-protocol`, `mctl run` SHALL exit with 0 when there was no `error` event,
with 1 when the tool sent an `error` or `mctl` could not start it, and with 2 after an `error` with one of the
codes reserved for `mctl`: a crash or an exceeded limit. When several apply, the highest counts. A limit
exceeded after the outcome is only a warning and does not change the exit code. The exit code of the tool
itself SHALL NOT be passed on.

#### Scenario: Only a problem in the log
- **WHEN** a tool logs a message of level `error` and then sends a `result`
- **THEN** the exit code is 0

#### Scenario: An expected failure
- **WHEN** a tool sends an `error`, whether it then exits with 1 or with 0
- **THEN** the exit code is 1

#### Scenario: The interpreter is missing
- **WHEN** the command of the tool's runtime does not exist
- **THEN** the exit code is 1

#### Scenario: A crash
- **WHEN** a tool exits with 3
- **THEN** the exit code is 2

#### Scenario: Too slow
- **WHEN** a tool is stopped by its time budget before it sent an outcome
- **THEN** the exit code is 2

#### Scenario: Too slow after the result
- **WHEN** a tool sends a `result` and is then stopped by its time budget
- **THEN** the exit code is 0

### Requirement: doctor checks the setup
`mctl doctor` SHALL check the config, the tools roots, every manifest, the command of each runtime that a
tool uses, and the required config keys of every tool, without running a tool. An id that two tools have is a
failure too, and so is a root that is not a directory. It SHALL exit with 1 when a check fails and with 0
otherwise. A missing user config, a root that does not exist, finding no tool, and the command of a runtime that
starts and does not answer in time are warnings, not failures.

#### Scenario: A manifest that is not valid
- **WHEN** a root has a valid tool and one with an invalid manifest
- **THEN** the invalid one is reported as a failure, and the exit code is 1

#### Scenario: Two tools with one id
- **WHEN** two roots each have a tool with the id `dup`
- **THEN** the manifest in the second root is reported as a failure, and the exit code is 1

#### Scenario: An interpreter that is missing
- **WHEN** a tool uses a runtime whose command does not exist, and there is no fault in the config
- **THEN** it is reported as a failure, and the exit code is 1

#### Scenario: An interpreter that is slow
- **WHEN** a tool uses a runtime whose command starts and has not answered after 10 seconds
- **THEN** a warning says that it did not answer in time and what to do, it is neither shown as good nor said to be missing,
  and the exit code is 0

#### Scenario: Only warnings
- **WHEN** the config is valid and `M_CONTROL_TOOLS_ROOT` names only a root that does not exist
- **THEN** warnings are shown, and the exit code is 0

#### Scenario: A root that is a file
- **WHEN** one root is the path of a file and another one has a tool
- **THEN** the first is reported as a failure and the tool is checked, and the exit code is 1

### Requirement: doctor shows the installation
`mctl doctor` SHALL show what `mctl --version` shows and, for an installed version, the one that `mctl rollback`
goes back to, or that there is none. When it cannot tell because the record of the current and the previous
version is damaged, that is a failure.

#### Scenario: After the first install
- **WHEN** only one version was ever installed
- **THEN** `mctl doctor` says that there is no version to go back to, and this is not a failure

### Requirement: doctor names missing config keys
`mctl doctor` SHALL report, for each tool, every required key that is not set, is `null` or is an empty
string. It SHALL NOT report optional keys.

#### Scenario: A half-finished config
- **WHEN** a tool requires `azdo.token` and the config has an empty string there
- **THEN** the key is reported as missing for that tool, and the exit code is 1

### Requirement: doctor says what a broken config kept it from checking
When the config is not valid, `mctl doctor` SHALL report that as a failure and go on with the other checks. It
SHALL say that the tools roots from the config are not included and that the required config keys were not
checked. It SHALL NOT report a key as missing. A runtime whose default command does not exist, or is a Python
that is too old, SHALL be a warning then, not a failure, which says that the commands from the config were not used.

#### Scenario: A comma too many
- **WHEN** the config is not valid JSON, and a tool requires a key that is set in it
- **THEN** the config is reported as a failure, and the exit code is 1
- **AND** `mctl doctor` says that the required keys were not checked, and names no key as missing
- **AND** it says that the tools roots from the config are not included

#### Scenario: The config names the command of a runtime
- **WHEN** the config is not valid JSON, a tool uses Python, and the default command for Python does not exist
- **THEN** a warning says so, and that the commands from the config were not used
- **AND** the config is the only failure

### Requirement: hub start starts the hub of this copy
`mctl hub start` SHALL start the hub that belongs to this `mctl` as a process of its own, and never one of another copy.
It SHALL return when that hub answers, and print its address. When the hub does not start within 15 seconds, or ends
before it answers, the command SHALL print the reason on standard error and exit with 1. The exit code SHALL be 0 only
when the hub of this copy runs.

#### Scenario: Started
- **WHEN** no hub runs and the user runs `mctl hub start`
- **THEN** the address is printed, the exit code is 0, and the health of the hub can be read at once

#### Scenario: It runs already
- **WHEN** the hub of this copy runs and the user runs `mctl hub start`
- **THEN** the message says so, the same hub goes on, and the exit code is 0

#### Scenario: One of another copy runs
- **WHEN** a hub of another copy runs in the same state folder
- **THEN** it goes on, the message names its version, its folder and how to stop it, and the exit code is 1

#### Scenario: It crashes at once
- **WHEN** the hub ends 100 ms after its process has started, before it answers
- **THEN** the reason is printed, and the exit code is 1

#### Scenario: The state folder cannot be used
- **WHEN** the path of the state folder is a file, or the folder cannot be written
- **THEN** the message names the path, and the exit code is 1

#### Scenario: An installed version
- **WHEN** the user runs the installed `mctl hub start`, and the hub is missing in its version
- **THEN** nothing is started, the message says that this version is damaged and points to the installer, and the exit
  code is 1

#### Scenario: A checkout that was not built
- **WHEN** the hub of a checkout was not built yet and the user runs `mctl hub start` there
- **THEN** the message names the command that builds it, and the exit code is 1

### Requirement: A start that fails leaves nothing and says why
When a hub ends before it answers and gives no reason, `mctl hub start` SHALL say where to look, and whether anything
can be written there. When the command is cancelled while it waits, it SHALL leave no hub behind, unless that hub runs by
then: another command can have said so already.

#### Scenario: A full disk
- **WHEN** nothing can be written into the state folder, so that the hub ends without a word
- **THEN** the message says that nothing can be written there and why, and the exit code is 1

#### Scenario: Cancelled
- **WHEN** the user presses Ctrl+C while `mctl hub start` waits for the hub that it has started
- **THEN** that hub is ended, the message says so, and the exit code is 1

#### Scenario: Cancelled too late
- **WHEN** the user presses Ctrl+C, and the hub runs already when the command looks once more
- **THEN** the hub goes on, its address is printed, and the exit code is 0

### Requirement: A started hub is on its own
The hub that `mctl hub start` has started SHALL go on when the terminal, the script or the program that started it ends.
It SHALL NOT show a console window on Windows. Its working directory SHALL NOT be in a version or in a checkout.

#### Scenario: A person at a terminal
- **WHEN** the user runs `mctl hub start` in a terminal, also in Windows PowerShell 5.1
- **THEN** the prompt comes back as soon as the hub answers, and the hub goes on when the terminal is closed

### Requirement: Nobody waits for the end of a started hub
A command that has started a hub SHALL end as soon as that hub answers, whoever reads its output, and the hub SHALL NOT
hold that output open. There is one exception, on Windows: a program that reads the output of Windows PowerShell 5.1, or
of a pipeline in PowerShell 7, can have to wait until the hub ends. This holds for an install and a rollback too, which can also have started the
program of the autostart again: then until that one ends.

#### Scenario: A script that reads the output
- **WHEN** a script reads everything that `mctl hub start` prints until the end of the output, and no PowerShell of the
  exception is between the two
- **THEN** the script goes on as soon as the command has ended, while the hub runs

### Requirement: hub stop ends the hub
`mctl hub stop` SHALL end the hub of its state folder, whatever its version since the one that brought the proof, and
return when its process has ended. When the hub has not ended after 10 seconds, the command SHALL end the process by
force and say on standard error that this was not a clean stop. It SHALL end no process of which it is not sure that it
is this hub; then it SHALL say so and leave it. The exit code SHALL be 0 when no hub runs any more, also when none ran before, and 1 otherwise.

#### Scenario: Running
- **WHEN** a hub runs and the user runs `mctl hub stop`
- **THEN** its process has ended when the command returns, and the exit code is 0

#### Scenario: Nothing runs
- **WHEN** no hub runs
- **THEN** the message says so, and the exit code is 0

#### Scenario: A hub that hangs
- **WHEN** a hub runs but answers nothing
- **THEN** it is ended by force, standard error says so, and the exit code is 0

#### Scenario: The process cannot be told for sure
- **WHEN** a hub does not answer, and neither its record nor the system says for sure which process it is
- **THEN** no process is ended, the message says so, and the exit code is 1

### Requirement: hub status says what runs
`mctl hub status` SHALL say whether a hub runs in its state folder, and if so its address, its version and whether it is
installed or from a checkout, since when it runs, its process id and where its log is. When it is not the hub of this
copy, the command SHALL say so. The exit code SHALL be 0 when a hub runs and answers, and 1 otherwise.

#### Scenario: Running
- **WHEN** a hub runs
- **THEN** its address and version are printed, and the exit code is 0

#### Scenario: Another copy
- **WHEN** the hub that runs belongs to another copy than this `mctl`
- **THEN** both versions and folders are printed with how to change that, and the exit code is 0

#### Scenario: It does not answer
- **WHEN** a hub runs and does not answer within 3 seconds
- **THEN** the message says that it runs but does not answer, and how to end it, and the exit code is 1

#### Scenario: It ended without a clean stop
- **WHEN** no hub runs, and the last one was killed or crashed, or the computer was turned off
- **THEN** the message says that it did not stop cleanly and names its log, and the exit code is 1

### Requirement: No hub runs is said only when it is certain
On Windows and Linux, `mctl hub` SHALL say that no hub runs only when none has the state folder. A hub can have it and
not be reached, because its files there were deleted or because it stands still before it can be asked. `start` and
`status` SHALL then say so and how to end it, and exit with 1. `stop` SHALL treat it as a hub that hangs. All of this
needs the system to show that it is a hub of this user, which Windows cannot do without a record.

#### Scenario: Asked for
- **WHEN** a hub cannot be reached and the user runs `mctl hub status` or `mctl hub start`
- **THEN** nothing is started, the message says that a hub runs and how to end it, and the exit code is 1

#### Scenario: On Windows without a record
- **WHEN** a hub on Windows stands still before it has written its record, and the user runs `mctl hub status`, `start`
  or `stop`
- **THEN** nothing is started and nothing is ended, the message says that it can be a hub that hangs or a program of
  another user, and what to do in each case, and the exit code is 1

#### Scenario: The state folder was deleted
- **WHEN** a hub runs on Linux, its state folder is deleted, and the user runs `mctl hub stop`
- **THEN** it is ended by force, standard error says so, and the exit code is 0

#### Scenario: One that starts or ends
- **WHEN** a healthy hub starts or ends at the moment in which `mctl hub status` is run
- **THEN** the command waits for it for up to 3 seconds, and does not say that it cannot be reached

### Requirement: hub refuses what it does not know
`mctl hub` without one of its six commands, `start`, `stop`, `status`, `open`, `devices` and `hooks`, with another word,
with a further argument or with an option that the command does not have SHALL change nothing, print how to use it on
standard error and exit with 1. `open` has the options `--at=<address>` and `--no-browser`. The one exception is an
option of `start` and `stop` that an install and a rollback use. It is not in the help, and people and scripts SHALL NOT
rely on it.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the six commands are named, and the exit code is 1

#### Scenario: An option that open does not have
- **WHEN** the user runs `mctl hub open --print`
- **THEN** the usage is printed, no code is asked for, and the exit code is 1

#### Scenario: remove without an id
- **WHEN** the user runs `mctl hub devices remove`, which takes one id or several
- **THEN** the usage is printed, nothing is removed, and the exit code is 1

#### Scenario: hooks without a word
- **WHEN** the user runs `mctl hub hooks`
- **THEN** the usage is printed, nothing is started, and the exit code is 1

### Requirement: hub status says when the devices were lost
When the running hub found its file of devices damaged at its start, `mctl hub status` SHALL say so, with the name under
which the old file was kept and that every browser has to sign in again. When the hub could not open the file, the
command SHALL name the file, say that it was not changed and that nobody can sign in, and how to start the hub again.
The exit code SHALL stay what it is without these lines.

#### Scenario: A damaged file
- **WHEN** the hub was started with a `devices.json` that was cut off, and the user runs `mctl hub status`
- **THEN** the output says that the devices were lost and where the old file is, and the exit code is 0

#### Scenario: A file that another program kept
- **WHEN** the hub could not open `devices.json` at its start, and the user runs `mctl hub status`
- **THEN** the output says that the file is as it was and that the hub has to be started again, and the exit code is 0

### Requirement: mctl believes only a hub that proves itself
`mctl` SHALL treat a program on the local channel of a state folder as its hub only when the answer of that program
carries the proof that is in the record of that folder. `mctl` SHALL never send the proof. A hub that starts, stops or
is replaced at that moment SHALL NOT be taken for another program. A program that says nothing is another matter: see
"A silent program on Windows".

#### Scenario: A hub that starts and stops meanwhile
- **WHEN** a hub is started and stopped again and again while `mctl hub status` is run many times
- **THEN** every run says that the hub runs, starts or stops, or that none runs, and never that another program has its
  place

### Requirement: A program in the place of the hub is reported and left alone
Of a program that has the channel, the lock or both and does not prove to be the hub, `mctl hub status`, `start` and
`stop` SHALL say that it did not prove to be the hub of the user, that no hub can start while it runs, and what to do,
and SHALL exit with 1. `mctl` SHALL NOT use an address, a credential or a code from it, start a hub next to it, or end a process that
it names.

#### Scenario: A program that answers like a hub
- **WHEN** no hub runs, another program has the names of the hub and answers `status` as a running hub would, and the
  user runs `mctl hub status`
- **THEN** the message says that another program has the place of the hub and what to do, nothing of its answer is
  shown, and the exit code is 1

#### Scenario: The record of a hub that was killed
- **WHEN** the record of a killed hub is still there, and another program has the names and answers with a proof that it
  made up
- **THEN** `mctl hub status` says the same, and the exit code is 1

#### Scenario: start
- **WHEN** such a program has the names and the user runs `mctl hub start`
- **THEN** nothing is started, no process of this command is left, the message says why, and the exit code is 1

#### Scenario: stop
- **WHEN** such a program names a process of the user in its answer and holds the name of that process, and the user
  runs `mctl hub stop`
- **THEN** that process goes on, the program is not sent the command to stop, and the exit code is 1

#### Scenario: A program that only holds the names
- **WHEN** another user has the lock and says nothing, no hub of the user runs, and on Windows no process has the id of
  the record
- **THEN** `mctl hub status` and `start` say that a program has the place of the hub, and do not say that a hub runs

### Requirement: A silent program on Windows
Windows does not show `mctl` whose program has a name. When a hub was killed there, its record is still in the state
folder and its process id belongs to another process by now, a program that says nothing SHALL count as a hub that
hangs. If it also has the name of that process, `mctl hub stop`, an install and a rollback end that process by force.
The other program cannot choose which process that is. This is a known limit and not a promise.

#### Scenario: The known limit
- **WHEN** the record of a killed hub names an id that now belongs to another process of the user, and another user has
  the name of that process and the channel or the lock, and says nothing
- **THEN** `mctl hub status` and `start` say that a hub runs and does not answer or cannot be reached, and
  `mctl hub stop` ends that process

### Requirement: A secret is asked only from a proven hub
`mctl` SHALL ask for a credential or a code only after the hub has proven itself in the same command.

#### Scenario: A secret
- **WHEN** another program has the names of the hub, and a client of `mctl` asks for the credential or for a code
- **THEN** the program gets neither question, and the client learns that no hub of the user answers

### Requirement: Only the process of the record is ended by force
When a hub does not end by itself, `mctl` SHALL end by force only the process that the record of the state folder names
and that the system confirms: on Linux the process that holds the lock, as the system itself reports for the processes
of the user, also when no record is left; on Windows the process of the record, when somebody holds the name of that
process. It SHALL never end a process because an answer without the proof names it.

#### Scenario: A hub that hangs
- **WHEN** the hub of the user hangs and the user runs `mctl hub stop`
- **THEN** the process of the record is ended by force, and the exit code is 0

#### Scenario: An old record on Linux
- **WHEN** the record of a killed hub names an id that now belongs to another process of the user, another user holds
  the lock and the name of that process, and the user runs `mctl hub stop` on Linux
- **THEN** that process goes on, and the exit code is 1

### Requirement: No hub is believed without the proof
A program that answers without a proof SHALL NOT count as the hub, whatever the record has. This holds for a hub of a
version from before the proof too: `mctl` SHALL show nothing of its answer, ask it for no secret and not end it.

#### Scenario: No way around
- **WHEN** the record has a proof, has none or an empty one, or there is no record, and a program with the names answers
  without a proof, with an empty one or with one of another type
- **THEN** it does not count as a hub of any version

### Requirement: The message does not claim more than is known
When an answer or the record has no proof, or when somebody says nothing and the system does not show whose it is, the
message SHALL say that it can also be a hub of the user, and what to do then. The same SHALL hold for a wrong proof,
unless the system shows that no process of the user has the lock. The message SHALL name a process only from the record
or from the system, never from the answer.

#### Scenario: A hub of an older checkout
- **WHEN** a hub from before the proof runs, and the user runs `mctl hub status`, `start` or `stop` of a newer `mctl`
- **THEN** the message says that it can be a hub from before this version, names the process of the record and how to end
  it, that hub goes on, and the exit code is 1

#### Scenario: A hub that cannot write its record again
- **WHEN** the record of a running hub is deleted, the hub cannot write it again, and the user runs `mctl hub status`,
  `start` or `stop`
- **THEN** the hub goes on, and the message says that the hub cannot write `hub.json` into its state folder and what to
  do: on Linux as the most likely case, on Windows as one of two
- **AND** when the user may not write into the state folder at all, `start` on Linux says only that, names the folder and
  starts nothing
- **AND** when the hub can write there again, the next `mctl hub status` shows it as running

#### Scenario: A hub of an administrator on Linux
- **WHEN** root has started a hub in the state folder of the user, and the user runs `mctl hub status`
- **THEN** the message says that it was most likely started as administrator and has to be ended as administrator

### Requirement: An older mctl works with a hub that proves itself
The proof SHALL be an addition that an older `mctl` ignores: its `status`, `start` and `stop` SHALL work with a newer hub
as before.

#### Scenario: An older mctl and a newer hub
- **WHEN** a hub with a proof runs and the user runs `mctl hub status` and `mctl hub stop` of a version from before the
  proof
- **THEN** both work as they did before

### Requirement: doctor checks the version of Python
When a tool uses Python, `mctl doctor` SHALL show the version of the command that starts it. One that is too old for the
tools (`tool-protocol`) SHALL be a failure that says what to do. A command that exists but does not say its version SHALL
be a warning.

#### Scenario: A Python that is too old
- **WHEN** a tool uses Python, and its command, the default or the one in `runtimes.python`, is Python 3.10
- **THEN** a failure names the command, its version and the oldest one that works, and the exit code is 1

#### Scenario: A Python that is new enough
- **WHEN** a tool uses Python, and its command is Python 3.11 or newer
- **THEN** the command is shown with its version, and this is not a failure

#### Scenario: A command that does not say its version
- **WHEN** a tool uses Python, and its command exists and does not answer with the version of a Python
- **THEN** a warning says so, and this is not a failure

### Requirement: hub start says what was wrong at the start
When the hub that `mctl hub start` has started, or found running, replaced a damaged store or a damaged file of devices
at its start, or could not open the file of devices, the command SHALL say so after the address, with what it means and
what to do. The exit code SHALL stay 0: the hub runs. This SHALL hold for a hub that an install or a rollback starts
too.

#### Scenario: A damaged store
- **WHEN** `hub.db` is damaged, and the user runs `mctl hub start`
- **THEN** the address is printed, then that the store was replaced, what was lost and where the old file is, and the
  exit code is 0

#### Scenario: A damaged file of devices
- **WHEN** `devices.json` is cut off, and the user runs `mctl hub start`
- **THEN** the output says that every browser has to sign in again, and the exit code is 0

#### Scenario: A good start
- **WHEN** nothing was wrong
- **THEN** the output is as before

### Requirement: hub status says what happened to the store
When the hub that runs has started with an empty store because the one it found was damaged, `mctl hub status` SHALL
say so and where the old file is, until that hub stops. When the hub runs on a store of a newer layout, it SHALL say
that too.

#### Scenario: A damaged store
- **WHEN** the hub was started on a damaged store, and the user runs `mctl hub status`
- **THEN** the output says that the store was replaced and names the file that was kept, and the exit code is 0

### Requirement: hub open opens the dashboard in the default browser
`mctl hub open` SHALL ask the hub of this copy for a one-time code, write a file into the state folder that leads a
browser to the page of that hub with the code after `#`, and hand that file to the program with which the system opens
such a file. It SHALL say that the dashboard opens and name the file, SHALL NOT wait for the browser, and SHALL exit
with 0 when the file was handed over.

#### Scenario: A hub runs
- **WHEN** a hub runs and the user runs `mctl hub open`
- **THEN** the default browser shows the dashboard, that browser is signed in, and the exit code is 0

#### Scenario: A folder with any name
- **WHEN** the path of the state folder has spaces, or letters that the code page of Windows does not have, and the user
  runs `mctl hub open`
- **THEN** the default browser shows the dashboard all the same

#### Scenario: The system has nothing to open it with
- **WHEN** the system has no program that opens such a file, and the user runs `mctl hub open`
- **THEN** the message names the file and says to open it in a browser within a minute, and the exit code is 1

### Requirement: hub open takes the port from the hub that gave the code
The address in the file SHALL have the port that the hub named in the same answer as the code, and never a port from a
setting or from an earlier answer.

#### Scenario: A hub on another port
- **WHEN** the hub listens on a port that the system chose, and the user runs `mctl hub open`
- **THEN** the browser is led to that port

### Requirement: The code of hub open is on no command line and in no output
`mctl hub open` SHALL NOT print the code, and SHALL NOT pass it or an address with it as an argument to any program.
The file SHALL be readable by the user alone, where the system has such rights for a single file. There SHALL be at
most one such file in a state folder: the command writes over the one before, and `mctl hub start` and
`mctl hub stop` remove one that is left.

#### Scenario: What other users can see
- **WHEN** the user runs `mctl hub open` on Linux
- **THEN** the arguments of every program that it starts name the file and not the code, and the file has mode 600

#### Scenario: Twice
- **WHEN** the user runs `mctl hub open` twice
- **THEN** the state folder has one such file, with the second code

### Requirement: hub open opens nothing for a hub that it does not believe
`mctl hub open` SHALL write no file and start no program when no hub runs, when the hub starts or stops at that
moment and does not answer within the limit, when another program has the place of the hub, and when the hub is too old
to hand out a code or to have a page. It SHALL say which of these it is and what to do, and exit with 1.

#### Scenario: No hub runs
- **WHEN** no hub runs and the user runs `mctl hub open`
- **THEN** the message says that none runs and how to start one, no browser opens, and the exit code is 1

#### Scenario: Another program has the names
- **WHEN** another program has the place of the hub and answers as a hub would
- **THEN** `mctl hub open` says what `mctl hub status` says of it, opens nothing, and exits with 1

### Requirement: hub open can lead to a page of a dev server
`mctl hub open --at=<address>` SHALL lead the browser to that address in place of the address of the hub, with a code
of the hub. It SHALL take only an address of this machine, `http://127.0.0.1:<port>` or `http://localhost:<port>`, and
SHALL refuse any other with a message and exit code 1, without asking the hub.

#### Scenario: A dev server
- **WHEN** a dev server serves the page on another port and passes `/api` on to the hub, and the user runs
  `mctl hub open --at=http://127.0.0.1:<that port>`
- **THEN** the page of the dev server is signed in

#### Scenario: An address elsewhere
- **WHEN** the user runs `mctl hub open --at=https://example.org`
- **THEN** a message says which addresses are taken, no code is asked for, and the exit code is 1

### Requirement: hub open can leave the browser to somebody else
`mctl hub open --no-browser` SHALL write the file, print its path on standard output and nothing else there, start no
program, and exit with 0.

#### Scenario: A window of its own
- **WHEN** a program runs `mctl hub open --no-browser` and opens the printed file in a browser of its choice within a
  minute
- **THEN** that browser shows the dashboard and is signed in

### Requirement: hub start --demo starts the demo hub of this copy
`mctl hub start --demo` SHALL start a hub with made-up sessions in the place of the demo, wait for it as for any hub,
and say that its sessions are made up. `--demo=<scene>` SHALL show that scene, also when the demo hub runs already.
The usage text SHALL name the option. A scene on any other command SHALL be refused as a way to call it that does not
exist. When it does not start, the message SHALL say that it is the demo hub that did not.

#### Scenario: Started
- **WHEN** the user runs `mctl hub start --demo` and no demo hub runs
- **THEN** one runs, the output has its address and the words "made up", and the exit code is 0

#### Scenario: Another scene for a demo that runs
- **WHEN** a demo hub shows `day` and the user runs `mctl hub start --demo=twenty`
- **THEN** the same process goes on, and its board has the twenty sessions

#### Scenario: A hub that is no demo has the place
- **WHEN** a hub without `--demo` runs in the folder that `mctl hub start --demo` uses
- **THEN** nothing is started, the message says that the hub there is no demo, and the exit code is 1

#### Scenario: The demo cannot have its port
- **WHEN** another program has the port of the demo, and the user runs `mctl hub start --demo`
- **THEN** the message says that the demo hub did not start and why, and the exit code is 1

### Requirement: stop, status and open mean the real hub unless --demo is given
`mctl hub stop`, `status`, `open` and `devices` SHALL act on the demo hub with `--demo`, and on the hub of this copy
without it. `start --demo`, `stop --demo`, `open --demo` and `devices --demo` SHALL leave a hub alone that is no demo, and
say so. They SHALL change no file in its folder then, also when that hub does not run. With `--demo`, every command of
`mctl hub` that a message names SHALL have `--demo` too. `--after-switch` SHALL never act on a demo hub, also not on one
that hangs.

#### Scenario: Only the demo runs
- **WHEN** only a demo hub runs and the user runs `mctl hub stop`
- **THEN** the demo hub goes on, and the output says that no hub runs

#### Scenario: Stopping the demo
- **WHEN** both run and the user runs `mctl hub stop --demo`
- **THEN** the demo hub has ended, and the other one goes on

#### Scenario: Opening the demo
- **WHEN** a demo hub runs and the user runs `mctl hub open --demo`
- **THEN** the browser is led to the address of the demo hub, and signed in there

#### Scenario: A hub that is no demo is where the demo should be
- **WHEN** a hub without `--demo` runs in the folder that `mctl hub stop --demo` uses
- **THEN** that hub goes on, the command has changed no file in its folder, the message says that it is no demo, and the
  exit code is 1

#### Scenario: A demo that has crashed
- **WHEN** the process of a demo hub was killed and the user runs `mctl hub status --demo`
- **THEN** the output says that it did not stop cleanly, and names `mctl hub start --demo`

#### Scenario: An install while a demo runs
- **WHEN** a demo hub runs and another version is installed
- **THEN** the demo hub goes on

#### Scenario: The devices of the demo
- **WHEN** a browser is signed in to each of the two hubs, and the user removes the one of the demo with `--demo`
- **THEN** that one is signed out, and the browser of the other hub is not

#### Scenario: An install with the variable on a demo that hangs
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo that hangs, and another version is installed
- **THEN** the demo hub is not ended

### Requirement: hub status says when a hub is a demo
For a demo hub, `mctl hub status --demo` SHALL begin with a line that says so and that its sessions are made up. Without `--demo`, it SHALL add one line with the address of a demo hub of this copy
that runs, and how to stop it. A demo hub that does not answer SHALL NOT hold up the command for more than about half a
second, and nothing SHALL be said about it.

#### Scenario: The demo
- **WHEN** a demo hub runs and the user runs `mctl hub status --demo`
- **THEN** the first line says that the demo hub runs and that its sessions are made up

#### Scenario: A demo that was forgotten
- **WHEN** both run and the user runs `mctl hub status`
- **THEN** the output describes the real hub, and one line names the address of the demo and `mctl hub stop --demo`

#### Scenario: A demo that hangs
- **WHEN** both run, the demo hub hangs, and the user runs `mctl hub status`
- **THEN** the output is that of the real hub alone, and so is the exit code

#### Scenario: No demo
- **WHEN** no demo hub runs and the user runs `mctl hub status`
- **THEN** the output is what it was before this requirement

### Requirement: hub devices lists who is signed in
`mctl hub devices` SHALL print one line for each device of the running hub: the first eight characters of its id, what
it is, the day it was added, the day it was last here, or that it never was or that this is not known, and how many
pages it has open now. It SHALL mark the command line as the one that cannot be removed. It SHALL print no credential.

#### Scenario: Two browsers
- **WHEN** two browsers are signed in, one of them with a page open, and the user runs `mctl hub devices`
- **THEN** the output has three lines of devices, one says that a page is open, one is the command line, and the exit
  code is 0

#### Scenario: A browser from before
- **WHEN** a browser was signed in by a version that did not note when it was here, and has no page open since
- **THEN** its line says that this is not known, and not that it was never here

#### Scenario: A removal that is not written
- **WHEN** the hub could not write its file after a removal, and the user runs `mctl hub devices`
- **THEN** the output says that one removal is not on the disk yet

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub devices`
- **THEN** the output says so and how to start one, and the exit code is 1

#### Scenario: An older hub
- **WHEN** the hub that runs is from before this command
- **THEN** the output says that the hub is older and how to replace it, and the exit code is 1

### Requirement: hub devices remove signs devices out
`mctl hub devices remove` SHALL take one id or several, each by its first characters. It SHALL remove each of these
devices once, and say for each which one it was and how many pages it had open. The exit code SHALL be 0 only when every
one of them is removed and that is on the disk. Only a hub that has proven itself SHALL be asked. When the hub
refuses a removal, the message SHALL give the reason of the hub.

#### Scenario: Removed
- **WHEN** the user runs `mctl hub devices remove 3f9a`, and one browser has an id that begins so
- **THEN** that browser is signed out, the output names its whole short id, and the exit code is 0

#### Scenario: Several at once
- **WHEN** the user gives the ids of two browsers, one of them twice
- **THEN** both are signed out, each has one line, and the exit code is 0

#### Scenario: The file was not written
- **WHEN** the hub answers that the device is out and its file is not written
- **THEN** the output says that it is signed out for now and would be known again if the hub ends before the file is
  written, the other devices of the command are removed too, and the exit code is 1

#### Scenario: No answer
- **WHEN** the hub does not answer the removal
- **THEN** the output says that it is not known whether the device was removed, how to look, and which of the others were
  not tried, and the exit code is 1

#### Scenario: Two commands at once
- **WHEN** two commands remove the same browser at the same moment
- **THEN** it is signed out, one of them says so, and the other says that it is not signed in any more, with the exit
  code 1

#### Scenario: The hub refuses
- **WHEN** the hub refuses the removal of a device that was in its list
- **THEN** the message says what the hub said, such as that it is starting or stopping, that it is older than this command,
  or that it takes the device for the command line, and the exit code is 1

### Requirement: hub devices remove removes nothing when an id is wrong
Before it removes anything, `mctl hub devices remove` SHALL look up every id that it was given. Fewer than four
characters, a beginning that no device has, one that several devices have, and the command line SHALL each be named with
the reason. So SHALL the beginning of an id that several devices have in full: only the whole id removes these, and then
all of them. When there is one of them, nothing SHALL be removed.

#### Scenario: One of several is wrong
- **WHEN** the user gives the ids of two browsers and one that no device has
- **THEN** the wrong one is named, both browsers stay signed in, and the exit code is 1

#### Scenario: Two that begin alike
- **WHEN** two devices have an id that begins with what was given
- **THEN** both are named, nothing is removed, and the exit code is 1

#### Scenario: The command line
- **WHEN** the user gives the id of the command line
- **THEN** nothing is removed, the output says that it cannot be, and the exit code is 1

#### Scenario: Two devices with one id
- **WHEN** the file has two browsers with the same id, and the user gives its first characters
- **THEN** nothing is removed, and the message says that two devices have this id and that the whole id removes both
- **WHEN** the user gives the whole id
- **THEN** both are signed out, the output says that they were two, and no other device
  is removed

### Requirement: A command without --demo refuses the folder of a demo
When the state folder of a command of `mctl hub` without `--demo` belongs to a demo, as with a wrong
`M_CONTROL_STATE_DIR`, the command SHALL change nothing there, open nothing and list nothing, whether the demo hub runs,
hangs or does not run. It SHALL say that the folder belongs to a demo and how to reach that one, and exit with 1. What
it says about the way there SHALL be true also when the variable names a link to that folder.

#### Scenario: The demo runs
- **WHEN** `M_CONTROL_STATE_DIR` names the folder of a demo that runs, and the user runs `mctl hub start`, `stop`,
  `status`, `open`, `devices` or `devices remove` with the id of one of its browsers
- **THEN** the demo hub goes on with every browser that it knew, the message says that the folder belongs to a demo and
  names `--demo`, and the exit code is 1

#### Scenario: The demo hangs
- **WHEN** that demo hub hangs, and the user runs `mctl hub stop`
- **THEN** it is not ended, and the message and the exit code are the same

#### Scenario: The variable names a link
- **WHEN** a demo was started without `M_CONTROL_STATE_DIR`, the variable names a link to its folder, and the user runs
  `mctl hub stop`
- **THEN** the message says to set the variable as it was when that demo was started, or to unset it if it was not set, and
  `mctl hub stop --demo` ends that demo then

### Requirement: hub status --demo names no command that leaves the hub alone
When the place of the demo has the state of a hub that is no demo, `mctl hub status --demo` SHALL say so, also when that
hub does not answer, and SHALL name no command that would leave that hub alone.

#### Scenario: A real hub hangs in the place of the demo
- **WHEN** the folder `demo` leads to the folder of a real hub that hangs, and the user runs `mctl hub status --demo`
- **THEN** the message says that the hub there is no demo and does not answer, it does not name `mctl hub stop --demo`, and
  the exit code is 1

### Requirement: hub devices tells apart what looks alike
`mctl hub devices` SHALL show an entry that calls itself the command line and has a credential of its own as one that can be
removed, and apart from the command line. When several devices that can be removed have one id, it SHALL say so, and
that they are removed together.

#### Scenario: An entry that calls itself the command line
- **WHEN** somebody has written an entry into `devices.json` that calls itself the command line and has a credential, and
  the user runs `mctl hub devices`
- **THEN** its line does not say that it cannot be removed, and the line of the real command line does

#### Scenario: Two browsers with one id
- **WHEN** two browsers in the file have the same id
- **THEN** each has a line, and the output says that these two are removed together

### Requirement: doctor checks the profiles of agents
`mctl doctor` SHALL list the profiles that the user config names, and without profiles it SHALL say which one folder is
read. A list that cannot be used SHALL be a failure, with the agent, the number of the entry and the field. The other
checks SHALL still run, and the profiles SHALL be checked also when another section of the config is wrong.

#### Scenario: A list that cannot be used
- **WHEN** the second entry of Claude Code has a relative path
- **THEN** that is a failure which names Claude Code, entry 2 and `dir`, the exit code is 1, and the other checks
  still run

#### Scenario: No profiles
- **WHEN** the config names no profile
- **THEN** `mctl doctor` says whether a hub started in this terminal would read the folder of `CLAUDE_CONFIG_DIR` or
  the one in the home folder

### Requirement: doctor shows no label and no path of a profile
What `mctl doctor` says gets pasted into reports and into the chat of an agent. So it SHALL name a profile by its agent
and the number of its entry in the config, and SHALL show neither its label nor its path.

#### Scenario: A report
- **WHEN** the config names a folder with the label `work`, and the user runs `mctl doctor`
- **THEN** the profile is listed by its number, and neither its label nor its path is in the output

### Requirement: doctor warns of a profile that shows nothing or too much
These SHALL be warnings of `mctl doctor`, and no failures: a folder that does not exist; two entries whose paths lead
to the same folder; a name in the section `agents` that this version does not know, which is ignored, with the place
where it stands and not the name; and, once the config names profiles, a `CLAUDE_CONFIG_DIR` in this terminal that
names none of them, because the sessions of that folder are not shown.

#### Scenario: A folder with a typing mistake
- **WHEN** an entry names a folder that does not exist
- **THEN** a warning names the entry and says that nothing is read there until the folder exists, and the exit code
  is 0

#### Scenario: A field with a typing mistake
- **WHEN** entry 2 has a label and `path` instead of `dir`
- **THEN** a warning says that entry 2 has a field that is not known, and that it stands for the usual folder

#### Scenario: Two paths to one folder
- **WHEN** one entry names a folder and another one a link to it
- **THEN** a warning says that the sessions of that folder would be shown twice

#### Scenario: The folder of this terminal is not in the list
- **WHEN** the config names one profile, and `CLAUDE_CONFIG_DIR` names a third folder
- **THEN** a warning says that the sessions of that folder are not shown, and that an entry would change it

### Requirement: hub start and hub status say that the config was not used
When the hub that `mctl hub start` has started or found running, or that `mctl hub status` asks, could not use the
user config at its start, the command SHALL say so, with what it means and that `mctl doctor` says what is wrong.
The exit code SHALL stay what it is without that. A hub of a version that cannot tell SHALL NOT be taken for one that
could not use it.

#### Scenario: A broken config at the start
- **WHEN** the user config is no valid JSON, and the user runs `mctl hub start`
- **THEN** the address is printed, then that the config was not used and only one folder of each agent is read, and
  the exit code is 0

### Requirement: autostart turns what starts at logon on and off
`mctl autostart on`, `off` and `status` SHALL do what `autostart` says, and exit with 0 when the autostart is on after `on`, is off after `off`, and
is on and as `mctl` would write it at `status`. In every other case they SHALL exit with 1. Another word, no word or a further argument SHALL
change nothing, print how to use it on standard error and exit with 1. `on` SHALL say which screen the window takes or why there is none, when it
begins, and how to turn it off.

#### Scenario: Turned on
- **WHEN** the user runs the installed `mctl autostart on` on Windows
- **THEN** the exit code is 0, and the output names the screen or says why there is no window

#### Scenario: The program was not made
- **WHEN** the installer could not make the program for it, and the user runs `mctl autostart on`
- **THEN** nothing is changed, the message points to the installer, and the exit code is 1

#### Scenario: A misspelled word
- **WHEN** the user runs `mctl autostart onn`
- **THEN** the three commands are named, nothing is changed, and the exit code is 1

### Requirement: hub stop is remembered
When `mctl hub stop` has succeeded and the last hub did not end cleanly, `mctl hub status` SHALL go on saying so, and SHALL add that it was told to
stop. Nothing of m-control that starts a hub by itself SHALL take that for a crash.

#### Scenario: Ended by force
- **WHEN** `mctl hub stop` has ended a hub that hangs by force, and the user runs `mctl hub status`
- **THEN** the output says that it did not stop cleanly and that it was told to stop

### Requirement: doctor checks the autostart
On Windows, `mctl doctor` SHALL say whether the autostart is on. An entry that is not the one that `mctl` would write, a program that is not there or
that Windows does not let start, and a screen in the config that cannot be one are failures while it is on. Being off is none. An entry that the
user has switched off in the Task Manager, a Node that is gone and a list that nobody may read are warnings. No message SHALL show the entry or a path.

#### Scenario: An entry that was changed by hand
- **WHEN** somebody has changed the entry, and the user runs `mctl doctor`
- **THEN** it is a failure with the command that puts it right, and the exit code is 1

#### Scenario: Never turned on
- **WHEN** the autostart is off
- **THEN** `mctl doctor` says so and how to turn it on, and this is not a failure

### Requirement: hub start and hub status say that the folder of the variable is not read
When the hub that `mctl hub start` has started or found running, or that `mctl hub status` asks, was started with
`CLAUDE_CONFIG_DIR` naming a folder that is none of the profiles that its config names, the command SHALL say that the
sessions of that folder are not shown, and what changes it. It SHALL NOT show the path. Two paths that lead to one
folder SHALL count as one. The exit code SHALL stay what it is without that. When the hub cannot tell, nothing SHALL be
said.

#### Scenario: A folder that is not in the list
- **WHEN** the config names one profile, and the user runs `mctl hub start` where `CLAUDE_CONFIG_DIR` names a third folder
- **THEN** the address is printed, then that the sessions of that folder are not shown, without its path, and the exit
  code is 0
- **AND** `mctl hub status` says it from every terminal, for as long as that hub runs

#### Scenario: A folder that is in the list
- **WHEN** `CLAUDE_CONFIG_DIR` is a link to the folder of an entry
- **THEN** nothing is said about it

#### Scenario: No list
- **WHEN** the config names no profile
- **THEN** the folder of `CLAUDE_CONFIG_DIR` is the one that is read, and nothing is said about it

### Requirement: hub hooks try says whether a hook reaches the hub
`mctl hub hooks try` SHALL run the program for hooks five times as an agent runs it, with a made-up event that
changes no session, and SHALL say whether the hub took it and how long the program took: the middle value and the
slowest, in milliseconds. It SHALL exit with 0 when every run reached the hub, and with 1 otherwise. It SHALL change
no file.

#### Scenario: A hub runs
- **WHEN** a hub runs and the user runs `mctl hub hooks try`
- **THEN** it says that the hub took the event, names two times, and exits with 0

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub hooks try`
- **THEN** it says that no hub runs and how long the program took to give up, and exits with 1

#### Scenario: A hub from before hook events
- **WHEN** the hub that runs is older than this command
- **THEN** it says that this hub takes no hook events and how to replace it, and exits with 1

#### Scenario: An installed copy
- **WHEN** the installed `mctl` runs the command
- **THEN** the program was started through the launcher, as the command in the settings of an agent starts it

### Requirement: hub hooks has no demo
`mctl hub hooks` with `--demo` SHALL change nothing, say that a demo takes no hooks, and exit with 1.

#### Scenario: try with --demo
- **WHEN** the user runs `mctl hub hooks try --demo`
- **THEN** nothing is started, and the exit code is 1

### Requirement: hub hooks installs, removes and shows the hooks of an agent
`mctl hub hooks install`, `remove` and `status` SHALL work for Claude Code, on every profile that the user config
names, or on the usual config folder when it names none, and with `--profile=<label>` on that one alone. They SHALL
work with a hub running and with none, and SHALL talk to no hub. The exit code SHALL be 0 when every profile is as the
command leaves it, and 1 otherwise; for `status` it SHALL be 0 whenever the settings of every profile could be read and
understood.

#### Scenario: No hub
- **WHEN** no hub runs and the user runs `mctl hub hooks install`
- **THEN** the hooks are installed

#### Scenario: A label that the config does not have
- **WHEN** the user runs `mctl hub hooks status --profile=home`, and no profile has that label
- **THEN** nothing is read, the usage names the option, and the exit code is 1

#### Scenario: A folder that is not there
- **WHEN** the config names a folder that is not there, and the user runs `install`
- **THEN** it is not made, the message says so, and the exit code is 1

#### Scenario: The usual folder is not there
- **WHEN** the config names only other folders, the usual one is not there, and the user runs `install`
- **THEN** it is not made and left out, and the exit code says nothing about it

#### Scenario: A config that cannot be used
- **WHEN** the user config is damaged, or its list of profiles breaks a rule, and the user runs one of the three
- **THEN** no settings file is read or changed, the message names `mctl doctor`, and the exit code is 1

#### Scenario: A checkout
- **WHEN** `install` is run from a checkout, and no installed m-control is on the machine
- **THEN** nothing changes, and the message says that the hooks run the installed m-control, and how to install it
