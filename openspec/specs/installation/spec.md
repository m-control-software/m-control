# Installation

## Purpose
How a commit of m-control becomes the `mctl` of daily use, and how that copy stays apart from the checkout it
was made from. The installer is `scripts/install.ps1` on Windows and `scripts/install.sh` elsewhere. It does the
first install and every update.

## Requirements

### Requirement: An installed version is a copy of one commit
The installer SHALL build the commit that is checked out and install the command line, the hub and all tools of that
commit as one version, named after the release and the commit. What happens in the checkout afterwards SHALL NOT
change what the installed `mctl` does: another branch, an edited file, or a checkout that is deleted.

#### Scenario: Another branch
- **WHEN** a version is installed and then another branch is checked out
- **THEN** `mctl --version`, `mctl list` and `mctl run` answer as before

#### Scenario: The checkout is gone
- **WHEN** the checkout is deleted after the install
- **THEN** the installed tools still run
- **AND** `mctl hub start` starts the hub

### Requirement: The installer refuses what it cannot name truthfully
The installer SHALL install nothing and exit with 1 when something that goes into a version has changes that are
not committed, new files included, and SHALL name those files. It SHALL do the same when the checkout moves to
another commit or gets such a change while it works. A changed test in `apps`, `packages` or `tools` counts too,
although no test is installed. A change outside of what a version is built from, such as in `docs`, SHALL NOT stop it.

#### Scenario: A tool with an edit
- **WHEN** a file of a tool is changed but not committed, and the user runs the installer
- **THEN** the message names the file, and the installed version is the same as before

#### Scenario: A branch is switched during the build
- **WHEN** an agent checks out another commit while the installer builds
- **THEN** the installer says so and exits with 1, and the installed version is the same as before

### Requirement: An install that does not finish changes nothing in use
Until the new version is complete, and its `mctl` and its hub have been tried once, the version in use SHALL stay the
current one. This SHALL hold when the installer fails, when the disk is full, and when the installer is killed at any
moment. Trying the new hub SHALL leave a hub that runs alone. Running the installer again SHALL finish the job. A tool that runs during one update SHALL be able to finish with the files of
its version. After a second update those files can be gone.

#### Scenario: Killed during the copy
- **WHEN** the installer is killed while it copies files
- **THEN** `mctl` runs the version from before, and the next run of the installer succeeds

#### Scenario: The new version does not start
- **WHEN** the new `mctl` fails or gives no answer when the installer tries it
- **THEN** the installer exits with 1 and says why, and `mctl` runs the version from before

#### Scenario: The new hub does not start
- **WHEN** a hub runs, and the one of the new version fails or gives no answer when the installer tries it
- **THEN** the installer exits with 1 and says why, and `mctl` runs the version from before
- **AND** the hub that ran goes on as the same process

#### Scenario: A download during an update
- **WHEN** a tool runs for an hour and the user installs an update meanwhile
- **THEN** the tool ends as it would have without the update, and the next `mctl run` uses the new version

### Requirement: One install at a time
While an install or a rollback runs, a second install and a `mctl rollback` SHALL change nothing, say why and exit
with 1. An installer that was killed SHALL NOT keep the next one from running.

#### Scenario: Two checkouts
- **WHEN** installers of two checkouts are started for the same user at the same time
- **THEN** one of them installs its version and the other one exits with 1, and `mctl` works

### Requirement: The previous version stays for a rollback
The version that was current before an install SHALL stay on the disk, and `mctl rollback` SHALL make it the current
one without the checkout, a build or the network. A second rollback SHALL go forward again. Older versions SHALL be
removed. When there is no previous version, `mctl rollback` SHALL change nothing, say so and exit with 1.

#### Scenario: Back and forward
- **WHEN** version A and then version B is installed, and the user runs `mctl rollback` twice
- **THEN** `mctl` runs A after the first one and B after the second

#### Scenario: Right after the first install
- **WHEN** the user runs `mctl rollback` and only one version was ever installed
- **THEN** nothing is changed, and the exit code is 1

### Requirement: The installer repairs a damaged install
When files of the current version, or the record of which version is current, are damaged, the installer SHALL
install a working version, and say what was damaged. A version with missing or changed files SHALL NOT become the
one that a rollback goes back to. When no other version is whole, there SHALL be none to go back to.

#### Scenario: A changed file in the current version
- **WHEN** versions A and B are installed, a file of B is damaged, and the user installs the commit of B again
- **THEN** `mctl` runs a whole copy of B, and `mctl rollback` goes back to A

#### Scenario: The record is damaged
- **WHEN** the record of the current version is damaged, and the user runs the installer
- **THEN** the installer succeeds, and `mctl rollback` says that there is nothing to go back to

### Requirement: The installer takes only checkouts out of the config
The installer SHALL create a user config when there is none. From one that exists, it SHALL remove every entry of
`paths.toolsRoots` that is the `tools` folder of an m-control checkout, name it, and change nothing else. When there
is nothing to remove, it SHALL NOT write the file. A config that is not a JSON object in UTF-8, or whose `paths` or
`paths.toolsRoots` has the wrong type, SHALL stop it before it installs anything. Other faults do not.

#### Scenario: A config from an older installer
- **WHEN** `paths.toolsRoots` names the tools of a checkout and a personal root, and a tool has a token
- **THEN** only the personal root is left there, and the token is unchanged and not printed

#### Scenario: Another version of the config
- **WHEN** the config has `configVersion` 2, which `mctl run` refuses
- **THEN** the installer installs the version, and exits with 0

### Requirement: Other paths into a checkout are only reported
The installer SHALL warn about any other tools root, and any setting of a tool, that is a path in an m-control
checkout, and leave it as it is. It SHALL name the setting. No message SHALL contain a value from `tools`.

#### Scenario: A pack folder in the checkout
- **WHEN** a setting of a tool is a folder in the checkout
- **THEN** the setting is unchanged, and the installer names its key

### Requirement: What starts m-control survives an update
`mctl`, `mm`, the Claude Code hooks that `agent-status` sets up and the native messaging host that `chrome-bridge`
sets up SHALL run the current version after every update and rollback, without being set up again.

#### Scenario: A hook after an update
- **WHEN** the hooks were set up with one version and another one is installed
- **THEN** the hook of the new version runs, and the settings of Claude Code are unchanged

### Requirement: The Chrome extension follows the version
Chrome loads the extension of `chrome-bridge` from a folder that is the same for every version. Once
`chrome-bridge` is set up, that folder SHALL hold the extension of the current version after every update and
rollback, and the user SHALL be told when it changed.

#### Scenario: An update with a new extension
- **WHEN** `chrome-bridge` is set up and an installed version brings another extension
- **THEN** the folder holds the new files, and the installer says that Chrome has to load them again

### Requirement: A damaged install does not disturb Claude Code
A hook that cannot start, because m-control is damaged, SHALL print nothing and exit with 0.

#### Scenario: The record is damaged and a hook runs
- **WHEN** the record of the current version is damaged and Claude Code runs a hook
- **THEN** the hook prints nothing and exits with 0
- **AND** `mctl` prints a message that points to the installer, and exits with 1

### Requirement: The rest of the PATH stays as it is stored
On Windows, the installer SHALL add the folder of the commands at the end of the user's PATH, unless it is
there already, also when it is written there with a variable such as `%USERPROFILE%`. Everything else in that
PATH SHALL stay as it is stored: variables are not replaced by their values, and the type of the registry value
does not change. When the installer added the folder, a terminal that is opened afterwards SHALL find `mctl`.

#### Scenario: A PATH with variables
- **WHEN** the user's PATH is stored as `%JAVA_HOME%\bin`, in a value that Windows expands, and the installer
  runs for the first time
- **THEN** the stored PATH begins with `%JAVA_HOME%\bin` and ends with the folder of the commands
- **AND** Windows still expands it

#### Scenario: The entry is there
- **WHEN** the user's PATH has `%USERPROFILE%\.m-control` or the same folder in full
- **THEN** the installer does not change the PATH

#### Scenario: No PATH yet
- **WHEN** the user has no PATH of their own
- **THEN** the folder of the commands is the only entry

### Requirement: A running hub follows the version
When an installed hub runs while an install or a rollback makes a version with a hub the current one, the hub of that
version SHALL run afterwards and the other one SHALL have ended, also when it hung. A hub of that same version that
answers SHALL go on as the same process.

#### Scenario: An update and a rollback
- **WHEN** the hub of version A runs, and the user installs version B and later runs `mctl rollback`
- **THEN** only the hub of B runs after the first, and only the one of A after the second

#### Scenario: A hub that hangs
- **WHEN** the hub of version A does not answer any more, and the user installs version B
- **THEN** the user is told what is waited for, the hub of A is ended by force, and the hub of B runs

#### Scenario: A hub that hangs and ends by itself
- **WHEN** the hub of version A does not answer, and its process ends while the installation of version B waits for it
- **THEN** the user is told, and the hub of B runs

#### Scenario: The same version again
- **WHEN** the hub of the current version runs, and the user runs the installer again for the same commit
- **THEN** that hub goes on as the same process

#### Scenario: Killed after the switch
- **WHEN** the installer is killed when the new version is current and the hub of the old one still runs
- **THEN** `mctl hub status` says that the hub is not the one of this version
- **AND** running the installer again replaces it

### Requirement: A switch starts no hub when none runs
When no hub runs during an install or a rollback, or it is just being stopped, none SHALL be started, whatever ran at an
earlier time. Only when a hub hangs and the install or the rollback already waits for it, the hub of the new version
SHALL be started also if the user runs `mctl hub stop` meanwhile.

#### Scenario: Stopped by the user
- **WHEN** the user has stopped the hub and then installs an update or rolls back
- **THEN** no hub runs

#### Scenario: The hub is not used
- **WHEN** no hub runs, and the user installs an update
- **THEN** no hub is started, and the installer says nothing about one that runs or was stopped

### Requirement: A switch ends only the hub it is about
An install and a rollback SHALL NOT end a hub of a checkout that answers, and SHALL NOT end a process that is not
certain to be the hub. In the second case the user SHALL be told, and no second hub is started.

#### Scenario: A development hub next to it
- **WHEN** an installed hub and the hub of a checkout run, and the user installs an update
- **THEN** the hub of the checkout goes on as the same process

#### Scenario: The process cannot be told for sure
- **WHEN** the hub does not answer, nothing says for sure which process it is, and the user installs an update
- **THEN** no process is ended, the message says so, and the new version is the current one

### Requirement: A hub that does not start after a switch is reported
When the hub of the new current version does not start in the place of the one that ran, the installer or `mctl rollback`
SHALL say so and why, and how to try again. It SHALL say how to go back when there is a version to go back to, and
SHALL name no step that this version does not have.

#### Scenario: The new hub fails only when it runs
- **WHEN** a hub ran, the new one passed the trial of the installer, and it fails when it is started after the switch
- **THEN** the message has the reason and the two ways on, no hub runs, and the new version is the current one

### Requirement: No hub is left behind by a rollback to a version without one
When a rollback makes a version the current one that has no hub, an installed hub that runs SHALL be stopped, also when
it hangs. After the next rollback, forward again, the user starts it by hand.

#### Scenario: Back to a version without a hub
- **WHEN** a hub runs, and the user rolls back to v0.4.0, which has none
- **THEN** no hub runs when the command has ended, and `mctl` is the one of v0.4.0

#### Scenario: And forward again
- **WHEN** the user then runs `mctl rollback` again
- **THEN** no hub runs, and `mctl hub start` starts the one of the newer version

### Requirement: A switch leaves alone what is not the user's hub
When another program has the place of the hub and cannot prove to be the hub of the user, an install and a rollback
SHALL end nothing and start nothing, SHALL say so with what to do, and SHALL count as done. The same SHALL hold for a hub
from before the proof: it is not replaced, and the message says how to end it by hand. A program on Windows that says
nothing can count as a hub that hangs, with the consequences that `cli` names in "A silent program on Windows".

#### Scenario: Another program has the names
- **WHEN** no hub of the user runs, another program has the names of the hub and answers as a hub would, and the user
  installs an update or runs `mctl rollback`
- **THEN** the new version is the current one, no process is ended and none is started, and the output says that
  another program has the place of the hub

#### Scenario: A hub from before the proof
- **WHEN** a hub of a version from before the proof runs, and the user installs a version with it
- **THEN** the new version is the current one, the old hub goes on, and the output says that it can be a hub from before
  this version and how to end it

### Requirement: An update that fails because of the store leaves the store alone
When a hub ran, and the hub of the new version does not start after the switch because it cannot use or change the
store, the store SHALL be as it was before, and the new version SHALL stay the current one. The installer SHALL undo
nothing. It SHALL say why the hub does not run, that nothing in the store was changed, and how to go back. The hub of
the version from before SHALL start on that store after `mctl rollback`.

#### Scenario: A change of the layout fails
- **WHEN** a hub runs, and the hub of the new version fails while it changes the layout of the store
- **THEN** the message has the reason and the two ways on, no hub runs, and the new version is the current one
- **AND** after `mctl rollback` and `mctl hub start`, the hub from before runs with everything it had

### Requirement: A rollback keeps what the newer hub recorded
After `mctl rollback`, the hub of the older version SHALL run on the store that the newer one used, as long as that
store says that it can. Nothing that the newer hub recorded SHALL be removed by a rollback, and a second rollback,
forward again, SHALL find it. When the older hub cannot use the store, `mctl rollback` SHALL show what that hub says,
and the older version SHALL stay the current one.

#### Scenario: Back and forward
- **WHEN** version B has added to the layout of the store, and the user runs `mctl rollback` twice, with a hub running
- **THEN** the hub of A runs after the first one and the hub of B after the second, and no record is missing

#### Scenario: Back to a version that cannot use the store
- **WHEN** version B changed the store so that older hubs cannot use it, a hub runs, and the user runs `mctl rollback`
- **THEN** no hub runs, the message says what happened and names the ways on, and the store is unchanged

### Requirement: A version brings its page
An installed version SHALL hold the page of the dashboard that was built from its commit, and the hub of that version
SHALL serve that page and no other. A page file that is changed or missing in the current version, or one too many,
SHALL be repaired by the installer as any other file of the version.

#### Scenario: After an install
- **WHEN** the installer has switched to a version and its hub runs
- **THEN** `/` of that hub answers the page, and every file that the page names is answered too

#### Scenario: A file too many
- **WHEN** somebody has put a file or a link into the page of the current version, and the user installs its commit again
- **THEN** a new copy of the version is installed, and the output says that the old one is damaged

#### Scenario: A file too many in the version before
- **WHEN** a file too many is in the page of the version before, and the user installs another commit and rolls back
- **THEN** the rollback leads to the version before

#### Scenario: Back to the version before
- **WHEN** the user rolls back to a version that has a page of its own
- **THEN** the hub of that version serves its own page, and a browser that loads the address again shows it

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

### Requirement: A version brings the program for hooks
An installed version SHALL have the program that an agent runs for a hook, and it SHALL start through the launcher, also
when the checkout is gone.

#### Scenario: Without the checkout
- **WHEN** m-control was installed, the checkout was moved away, and the user runs `mctl hub hooks try`
- **THEN** the hub takes the event

### Requirement: The hooks that mctl installs survive an update
The hooks that `mctl hub hooks install` has written SHALL run the current version after every update and rollback,
without being installed again. With a version that does not have the program for hooks, as after a rollback to an
older one, a hook SHALL print nothing and exit with 0.

#### Scenario: A rollback to a version from before the hooks
- **WHEN** the hooks are installed, and the user rolls back to a version that has no program for hooks
- **THEN** the agent runs as without a hook, and nothing is printed
