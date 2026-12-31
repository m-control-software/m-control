# Spec Delta

## MODIFIED Requirements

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
