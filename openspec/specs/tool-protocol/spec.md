# Tool Protocol v1

## Purpose
How `mctl` and a tool talk while the tool runs: the request on standard input, the events on standard
output, the exit code, and the limits of a run. A tool in any language works when it follows this.

What a tool must do and what `mctl` guarantees are separate requirements, because `mctl` does not check
everything that a tool must do.

## Requirements

### Requirement: The request arrives on standard input
`mctl` SHALL start the tool as a process of its own, write one JSON object to its standard input and close
it. The object holds `context` with `toolId`, `config` (a flat map) and `workspaceRoot` (the absolute path
of the directory `mctl` was started in), and `input`. The tool SHALL get no command-line arguments and SHALL
run in the directory `mctl` was started in.

#### Scenario: A run with input
- **WHEN** the user runs `mctl run echo name=Ann` in a project directory
- **THEN** the tool reads `toolId` "echo", `workspaceRoot` with the path of that directory, and `input`
  `{"name":"Ann"}`
- **AND** its argument list is empty and its working directory is that directory

#### Scenario: A tool that does not read its request
- **WHEN** a tool closes its standard input and then reports a `result`
- **THEN** the run succeeds with that `result`

### Requirement: A tool takes everything from the request
A tool SHALL read standard input to its end and parse it before it does any work. It SHALL take its options
from `input` and its settings from `config`, never from command-line arguments.

#### Scenario: A request larger than a pipe holds
- **WHEN** the request is several hundred kilobytes long
- **THEN** the tool still reads all of it and works as with a short one

### Requirement: A tool writes only events to standard output
A tool SHALL write only events to standard output, each one a JSON object on a line of its own with `type`,
`ts` (an ISO 8601 time), `toolId` (its own id) and `payload`. `type` is `started`, `log`, `result` or
`error`. Text for people SHALL go into `log` events or to standard error.

#### Scenario: Every line is an event
- **WHEN** a tool runs to its end
- **THEN** every line on its standard output is a JSON object with those four fields

### Requirement: A tool reports exactly one outcome, last
A tool SHALL send `started` before anything else, then any number of `log` events, and then exactly one
outcome as its last event: a `result` when it succeeded or an `error` when it failed. Interim values SHALL
go into `log` events.

#### Scenario: A successful run
- **WHEN** a tool does its work without a failure
- **THEN** its first event is `started`, its last event is `result`, and it sends no other `result` or
  `error`

#### Scenario: A failed run
- **WHEN** a tool cannot do its work
- **THEN** its first event is `started`, its last event is `error`, and it sends no `result`

### Requirement: Payloads
The payload of `started`, `log` and `error` SHALL be an object. That of `log` SHALL have a `level` (`debug`,
`info`, `warn` or `error`) and a `message`, and may have `data`. That of `error` SHALL have a `message` and
`recoverable`, true when the user can fix the cause and false when it is a bug, and may have a `code` for
scripts. A `result` may have any payload, also `null`.

#### Scenario: A result without a value
- **WHEN** a tool sends a `result` with the payload `null` and exits with 0
- **THEN** the run succeeds

#### Scenario: A required setting is missing
- **WHEN** a tool runs without a config key that its manifest requires
- **THEN** it sends an `error` with `recoverable` true that names the key

### Requirement: Error codes of mctl are reserved
A tool SHALL NOT use the codes `TOOL_CRASH`, `RUNNER_TIMEOUT`, `RUNNER_MAX_OUTPUT_BYTES` and
`RUNNER_MAX_EVENTS` in its own `error` events. `mctl` uses them for a crash and an exceeded limit, and takes
them for that also when a tool sends them.

#### Scenario: A tool uses a reserved code
- **WHEN** a tool sends an `error` with the code `TOOL_CRASH` and exits with 1
- **THEN** `mctl run` exits with 2, as after a crash

### Requirement: A tool ends with the exit code of its outcome
A tool SHALL exit with 0 after a `result` and with 1 after an `error` for an expected failure. An exit code
of 2 or more SHALL mean a crash.

#### Scenario: The tool succeeded
- **WHEN** a tool sent a `result`
- **THEN** it exits with 0

#### Scenario: The user can fix the failure
- **WHEN** a tool sent an `error` with `recoverable` true
- **THEN** it exits with 1

### Requirement: Events are passed on in order, and other output is skipped
`mctl` SHALL pass on the events of a tool in the order of arrival. It SHALL skip a line that is not a JSON
object with a text `type`, `ts` and `toolId` and a `payload`, with a warning on standard error, and the run
SHALL go on. Empty lines are skipped without a warning.

#### Scenario: Plain text on standard output
- **WHEN** a tool prints the line `hello` and then a `result`
- **THEN** a warning about the line appears on standard error
- **AND** the run succeeds with that `result`

#### Scenario: The last line has no line break
- **WHEN** a tool exits right after a `result` without a line break at its end
- **THEN** the `result` is passed on

### Requirement: The number of outcomes is not checked
`mctl` SHALL pass on every outcome that a tool sends, also when there is more than one. It SHALL NOT report
a tool that exits with 0 without any outcome.

#### Scenario: Two results
- **WHEN** a tool sends two `result` events and exits with 0
- **THEN** both are passed on and the run succeeds

#### Scenario: No outcome
- **WHEN** a tool exits with 0 and sends no event
- **THEN** the run succeeds and shows nothing

### Requirement: A crash becomes an error event
`mctl` SHALL add an `error` event with the code `TOOL_CRASH` and `recoverable` false when a tool that it did
not stop exits with 2 or more, is killed by a signal, or exits with another code than 0 without an `error`
event of its own. It SHALL do so also when the tool has already sent its outcome. The one case where `recoverable` is
true is a Python that is too old, see "Python tools need Python 3.11".

#### Scenario: An exception that nobody caught
- **WHEN** a tool exits with 1 and has sent no `error`
- **THEN** an `error` with the code `TOOL_CRASH` follows

#### Scenario: A crash after the result
- **WHEN** a tool sends a `result` and then exits with 3
- **THEN** the `result` is passed on and an `error` with the code `TOOL_CRASH` follows

#### Scenario: An expected failure
- **WHEN** a tool sends an `error` and exits with 1
- **THEN** nothing is added

### Requirement: A run has limits
`mctl` SHALL stop a tool that runs longer than its time budget, writes more than 10 MiB to standard output
or sends more than 10,000 events. It SHALL then report an `error` with the code `RUNNER_TIMEOUT`,
`RUNNER_MAX_OUTPUT_BYTES` or `RUNNER_MAX_EVENTS` and `recoverable` false. When the tool has already sent its
outcome, a warning on standard error SHALL take the place of that `error`.

#### Scenario: The tool takes too long
- **WHEN** a tool is still running when its time budget is over
- **THEN** the run ends with an `error` with the code `RUNNER_TIMEOUT`

#### Scenario: Too much output
- **WHEN** a tool writes 11 MiB to standard output
- **THEN** the run ends with an `error` with the code `RUNNER_MAX_OUTPUT_BYTES`

#### Scenario: Too many events
- **WHEN** a tool sends 10,001 events and no outcome among the first 10,000
- **THEN** the run ends with an `error` with the code `RUNNER_MAX_EVENTS`

#### Scenario: The tool does not end after its result
- **WHEN** a tool sends a `result` and is still running when its time budget is over
- **THEN** the tool is stopped with a warning on standard error
- **AND** the `result` stays the only outcome

### Requirement: Stopping covers what the tool started
To stop a tool, `mctl` SHALL end the tool and every process below it: on Windows by force, on Linux and macOS
by asking each one to end (SIGTERM), so one that ignores this lives on. The run SHALL end within about two
seconds of the stop in any case. The run SHALL NOT wait for the processes below the tool to finish: one that
needs time to end, or ignores the request, can outlive the run, and may go unnoticed.

#### Scenario: Processes that end when asked
- **WHEN** a tool with a child process exceeds its time budget, and both end at once when asked
- **THEN** both are gone when the run is over

#### Scenario: A tool that ignores the request
- **WHEN** a tool on Linux ignores SIGTERM and exceeds a time budget of 1 second
- **THEN** the run ends after about 3 seconds, and the tool lives on
- **AND** a warning says that the tool may still be running

### Requirement: A stop that leaves something behind is reported
After a stop, `mctl` SHALL warn on standard error when the tool itself did not exit, when the processes below
it could not be stopped, or when one of them still holds the output of a tool that is gone.

#### Scenario: Only a silent child lives on
- **WHEN** a tool on Linux ends when asked, and its child ignores SIGTERM and does not hold the output
- **THEN** the child lives on, and there is no warning

### Requirement: A run ends when the tool exits
`mctl` SHALL end the run shortly after the tool itself has exited, once it has read what the tool wrote. A
process that the tool left running SHALL NOT hold up the run, turn it into a timeout or be stopped.

#### Scenario: A process that stays behind
- **WHEN** a tool starts a process that keeps the tool's output open, sends a `result` and exits
- **THEN** the run ends within a few seconds with that `result`
- **AND** the process keeps running

### Requirement: Standard error is passed on as it is
`mctl` SHALL pass the tool's standard error on to its own standard error without reading it as events or
changing it.

#### Scenario: A stack trace
- **WHEN** a tool writes a stack trace to standard error
- **THEN** it appears unchanged on the standard error of `mctl`

### Requirement: An event whose payload is not an object is skipped
`mctl` SHALL skip a `started`, `log` or `error` event whose payload is not an object, such as `null`, a text or a
list, like any other line of the wrong shape: with a warning on standard error, and the run SHALL go on. A skipped
`error` does not count as one. What happens when the fields inside such an object break the requirement "Payloads"
is not specified.

#### Scenario: A log event without a payload
- **WHEN** a tool sends a `log` event with the payload `null`, then a `result`, and exits with 0
- **THEN** a warning about the event appears on standard error
- **AND** the run succeeds with that `result`

#### Scenario: An error event without a payload
- **WHEN** a tool sends an `error` event with the payload `null` and exits with 1
- **THEN** a warning about the event appears on standard error
- **AND** the run ends as for a tool that sent no `error`: with an `error` with the code `TOOL_CRASH`

### Requirement: A request that cannot be read is not quoted
The request holds the config of the tool, which can have tokens. When a tool cannot read its request as JSON,
it SHALL say so in an `error` with `recoverable` false, and neither its events nor its standard error SHALL
contain any part of the request. The message may give the position of the fault.

#### Scenario: A token in the broken place
- **WHEN** the request is not valid JSON because a token stands there without quotes, at its start, in its
  middle or at its end
- **THEN** the tool sends an `error` with `recoverable` false, and no part of the token appears

#### Scenario: Bytes that are not text
- **WHEN** the request has bytes that are not valid UTF-8, and the tool refuses it because of them
- **THEN** the tool sends an `error` with `recoverable` false, and no part of the request appears

### Requirement: A tool ends only when its output has been taken
A tool SHALL NOT end before everything that it wrote to standard output has been taken, however slowly that is
read. This SHALL hold after a `result` and after an `error`.

#### Scenario: A large result and a slow reader
- **WHEN** a tool sends a `result` of 1 MB, and nobody reads its output for a second
- **THEN** the whole `result` arrives, and the exit code is 0

#### Scenario: A large error and a slow reader
- **WHEN** a tool sends a lot of output that ends in an `error`, and nobody reads it for a second
- **THEN** all of it arrives, and the exit code is not 0

### Requirement: Python tools need Python 3.11
A tool with the runtime `python` can count on Python 3.11 or newer. When such a tool exits with a code that makes `mctl`
add an `error` with the code `TOOL_CRASH`, and the command that started it is an older Python, that `error` SHALL have
`recoverable` true and name the command, its version, the oldest version that works and what to do. When `mctl` cannot
tell the version, the `error` SHALL be the one of any other crash. `mctl` SHALL NOT look at the version before or during
a run.

#### Scenario: Too old
- **WHEN** a Python tool cannot be loaded by Python 3.10 and exits with 1 without an `error`
- **THEN** an `error` with the code `TOOL_CRASH` and `recoverable` true follows, which names 3.10 and 3.11
- **AND** `mctl run` does not call it a bug, and exits with 2

#### Scenario: Another command in the config
- **WHEN** `runtimes.python` names a Python that is too old, the default command is new enough, and a Python tool
  crashes
- **THEN** the `error` names the command from the config

#### Scenario: A real bug
- **WHEN** a Python tool crashes on Python 3.11 or newer
- **THEN** the `error` has `recoverable` false and says nothing about the version

#### Scenario: It works all the same
- **WHEN** a Python tool runs to its `result` on Python 3.10
- **THEN** the run succeeds and nothing is added
