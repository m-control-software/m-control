# Command line

## Purpose
The commands of `mctl` as people and scripts use them: what they accept, what they print where, and how they
exit. Scripts and macros depend on the exit codes and on the output of `--json`.

## Requirements

### Requirement: Help
`mctl` without arguments, `mctl --help` and `mctl -h` SHALL print the usage with the commands `init`, `list`,
`run` and `doctor`, and exit with 0.

#### Scenario: No arguments
- **WHEN** the user runs `mctl`
- **THEN** the usage is printed and the exit code is 0

### Requirement: Unknown commands fail
`mctl` SHALL answer any other first argument with a message on standard error and exit code 1.

#### Scenario: There is no version option
- **WHEN** the user runs `mctl --version`
- **THEN** a message on standard error says that the command is unknown, and the exit code is 1

### Requirement: init creates the user config once
`mctl init` SHALL create the user config with the current `configVersion` and no tool sections. When `mctl`
runs from a checkout, it SHALL enter the tools of that checkout in `paths.toolsRoots`. It SHALL NOT change a
file that exists. The exit code is 0 in both cases.

#### Scenario: First use
- **WHEN** there is no user config and the user runs `mctl init`
- **THEN** a user config exists that `mctl` accepts

#### Scenario: The config exists
- **WHEN** the user runs `mctl init` again
- **THEN** the file is unchanged and the exit code is 0

### Requirement: list shows the tools
`mctl list` SHALL print the id, version, runtime and description of every tool, sorted by id, and exit with
0, also when it finds no tool. It SHALL work without a user config. Tools that are skipped SHALL be reported
on standard error.

#### Scenario: Without a config
- **WHEN** there is no user config and `M_CONTROL_TOOLS_ROOT` names a root with two tools
- **THEN** both are listed in the order of their ids

#### Scenario: No tools
- **WHEN** the root has no tool
- **THEN** `mctl` says so, names the roots it searched, and exits with 0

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
failure too. It SHALL exit with 1 when a check fails and with 0 otherwise. A missing user config, a root that does not exist, and finding no tool are
warnings, not failures.

#### Scenario: A manifest that is not valid
- **WHEN** a root has a valid tool and one with an invalid manifest
- **THEN** the invalid one is reported as a failure, and the exit code is 1

#### Scenario: Two tools with one id
- **WHEN** two roots each have a tool with the id `dup`
- **THEN** the manifest in the second root is reported as a failure, and the exit code is 1

#### Scenario: An interpreter that is missing
- **WHEN** a tool uses a runtime whose command does not exist
- **THEN** it is reported as a failure, and the exit code is 1

#### Scenario: Only warnings
- **WHEN** the config is valid and its only root does not exist
- **THEN** warnings are shown, and the exit code is 0

### Requirement: doctor names missing config keys
`mctl doctor` SHALL report, for each tool, every required key that is not set, is `null` or is an empty
string. It SHALL NOT report optional keys.

#### Scenario: A half-finished config
- **WHEN** a tool requires `azdo.token` and the config has an empty string there
- **THEN** the key is reported as missing for that tool, and the exit code is 1
