# Spec Delta

## MODIFIED Requirements

### Requirement: Help
`mctl` without arguments, `mctl --help` and `mctl -h` SHALL print the usage with the commands `init`, `list`, `run`,
`doctor`, `hub` and `rollback` and the option `--version`, and exit with 0.

#### Scenario: No arguments
- **WHEN** the user runs `mctl`
- **THEN** the usage is printed and the exit code is 0

## ADDED Requirements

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
- **WHEN** the user runs the installed `mctl hub start`, and its version has no hub
- **THEN** nothing is started, the message says that this version has no hub, and the exit code is 1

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
It SHALL NOT hold the output of the caller open, and SHALL NOT show a console window on Windows. Its working directory
SHALL NOT be in a version or in a checkout.

#### Scenario: A script that reads the output
- **WHEN** a script reads everything that `mctl hub start` prints until the end of the output
- **THEN** the script goes on as soon as the command has ended, while the hub runs

### Requirement: hub stop ends the hub
`mctl hub stop` SHALL end the hub of its state folder, whatever its version, and return when its process has ended. When
the hub has not ended after 10 seconds, the command SHALL end the process by force and say on standard error that this
was not a clean stop. It SHALL end no process of which it is not sure that it is this hub; then it SHALL say so and
leave it. The exit code SHALL be 0 when no hub runs any more, also when none ran before, and 1 otherwise.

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
`status` SHALL then say so and how to end it, and exit with 1. `stop` SHALL treat it as a hub that hangs.

#### Scenario: Asked for
- **WHEN** a hub cannot be reached and the user runs `mctl hub status` or `mctl hub start`
- **THEN** nothing is started, the message says that a hub runs and how to end it, and the exit code is 1

#### Scenario: The state folder was deleted
- **WHEN** a hub runs on Linux, its state folder is deleted, and the user runs `mctl hub stop`
- **THEN** it is ended by force, standard error says so, and the exit code is 0

#### Scenario: One that starts or ends
- **WHEN** a healthy hub starts or ends at the moment in which `mctl hub status` is run
- **THEN** the command waits for it for up to 3 seconds, and does not say that it cannot be reached

### Requirement: hub refuses what it does not know
`mctl hub` without one of its three commands, with another word or with a further argument SHALL change nothing, print
how to use it on standard error and exit with 1.

#### Scenario: A misspelled command
- **WHEN** the user runs `mctl hub stat`
- **THEN** the three commands are named, and the exit code is 1
