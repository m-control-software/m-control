# Spec Delta

## ADDED Requirements

### Requirement: The program of the window and the autostart is made on the computer
On Windows, an install SHALL make that program from the sources of its version, with the compiler that is a part of Windows, outside of the
versions in a folder whose path never changes. Nothing compiled by m-control SHALL be downloaded. Without the WebView2 SDK it SHALL be made without
the window, and SHALL look after the hub all the same.

#### Scenario: A first install
- **WHEN** the user installs on Windows without the SDK
- **THEN** the program is there, the autostart can be turned on, and the installer says how to have the window too

### Requirement: The installer asks before the download
Only a person SHALL be asked, once and before the build, whether to download the WebView2 SDK of Microsoft: not when it is there, not when the config
wants no window, and not in a run that nobody can answer. There the answer SHALL be no, and an option SHALL say yes or no. What is downloaded SHALL be
used only when it is the expected file by its hash.

#### Scenario: CI or an agent
- **WHEN** the input or the output of the installer is no terminal
- **THEN** it asks nothing and downloads nothing, and the install ends as usual

#### Scenario: Another file
- **WHEN** what was downloaded has another hash
- **THEN** it is deleted, nothing of it is used, the version is installed, and a warning says what was wrong and how to try again

### Requirement: A program that cannot be made stops no install
When the compiler is missing or fails, or Windows does not let the new program start, the version SHALL be installed and current, the program from before
SHALL stay as it was and go on, and a warning SHALL say why and how to try again.

#### Scenario: A compiler that fails
- **WHEN** the program of the new version does not compile
- **THEN** the exit code is 0, `mctl` runs the new version, and the program is the one from before

### Requirement: The program follows the version
After an install and after a rollback the program SHALL be the one of the current version, also when it runs: then it SHALL be ended, replaced and started
again. One that did not run SHALL NOT be started. When both versions have the same sources for it, it SHALL go on untouched. After a rollback to a version
from before it, the program SHALL stay and start the hub of that version.

#### Scenario: An update while it runs
- **WHEN** the program runs, and the user installs a version with other sources for it
- **THEN** the program of the new version runs, and so does the hub of the new version

#### Scenario: And back
- **WHEN** the user then runs `mctl rollback`
- **THEN** the program of the version before runs, and no download was needed

#### Scenario: The user has stopped the hub before
- **WHEN** the program runs, no hub does, and the user installs an update
- **THEN** no hub is started
