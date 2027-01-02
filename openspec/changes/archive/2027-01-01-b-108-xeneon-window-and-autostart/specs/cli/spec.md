# Spec Delta

## MODIFIED Requirements

### Requirement: Help
`mctl` without arguments, `mctl --help` and `mctl -h` SHALL print the usage with the commands `init`, `list`, `run`,
`doctor`, `hub`, `autostart` and `rollback` and the option `--version`, and exit with 0.

#### Scenario: No arguments
- **WHEN** the user runs `mctl`
- **THEN** the usage is printed and the exit code is 0

### Requirement: Nobody waits for the end of a started hub
A command that has started a hub SHALL end as soon as that hub answers, whoever reads its output, and the hub SHALL NOT
hold that output open. There is one exception, on Windows: a program that reads the output of Windows PowerShell 5.1, or
of a pipeline in PowerShell 7, can have to wait until the hub ends. This holds for an install and a rollback too, which can also have started the
program of the autostart again: then until that one ends.

#### Scenario: A script that reads the output
- **WHEN** a script reads everything that `mctl hub start` prints until the end of the output, and no PowerShell of the
  exception is between the two
- **THEN** the script goes on as soon as the command has ended, while the hub runs

## ADDED Requirements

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
