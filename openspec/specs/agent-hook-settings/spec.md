# agent-hook-settings Specification

## Purpose

What m-control writes into the settings file of an agent so that the agent runs its hook, what it leaves alone there,
and how a user finds out and undoes it.

## Requirements

### Requirement: install adds one handler for each event that is used
`mctl hub hooks install` SHALL add, to `hooks` in `settings.json` of each config folder of Claude Code that it is run
for, one handler for each event that m-control uses. A handler SHALL start the program for hooks through the launcher
of the installation, without a shell, with a time limit of 5 seconds, and SHALL name the agent that it was written for.

#### Scenario: Empty settings
- **WHEN** a config folder has no `settings.json`, or one without `hooks`, and the user runs `install`
- **THEN** the file has the two handlers of m-control, and every key that it had before

#### Scenario: After an update of m-control
- **WHEN** hooks were installed with one version and another one is installed
- **THEN** the settings are unchanged, and the hook of the new version runs

### Requirement: install, remove and status can be repeated
A second `install` SHALL change no byte of a file and SHALL write no backup. A second `remove` SHALL do the same.
`status` SHALL never change a file.

#### Scenario: Twice
- **WHEN** the user runs `install` twice
- **THEN** the file after the second run is byte for byte the file after the first, and there is one backup

#### Scenario: remove with nothing to remove
- **WHEN** the user runs `remove` for a folder that has no hook of m-control
- **THEN** no file changes, none is created, and the exit code is 0

### Requirement: What belongs to others is left as it is
`install` and `remove` SHALL leave every key of the file that is not `hooks`, every event that m-control does not use,
and every handler that is not its own, also in the same event and the same group, with their values and their order.
A key that m-control does not know SHALL stay. `remove` after `install` SHALL give back the content of before, except for what
was empty: see the scenario.

#### Scenario: Another tool has a hook for the same event
- **WHEN** `hooks.Stop` has a handler of another tool, and the user runs `install` and then `remove`
- **THEN** that handler is there after each, unchanged, and the file after `remove` has the content that it had before
  `install`

#### Scenario: A key from a later version of the agent
- **WHEN** the settings have a key that m-control has never seen, with an object as its value
- **THEN** it is there after `install`, with the same value

#### Scenario: The form of the file
- **WHEN** a file in the form that a program writes, with another indent, the line ends of Windows, a byte order mark or no
  last line, gets the hooks and loses them again
- **THEN** it has every byte of before

#### Scenario: What was empty
- **WHEN** there was no file, or a `hooks` or a list of a used event with nothing in it, and the user runs `install` and then
  `remove`
- **THEN** the file stays, as an empty object when nothing else is in it, and the empty list or `hooks` can be gone

### Requirement: A backup is made before every change
Before `install` or `remove` changes a settings file, it SHALL write a copy of the file as it was next to it, with the
same rights and owner, with the time in its name, and SHALL say its name. On Windows a new file has the rights that its folder
gives. It SHALL keep the newest three of its copies, and SHALL delete no file with a name that it does not make itself. A
run that changes nothing SHALL leave none.

#### Scenario: A change
- **WHEN** `install` changes a settings file
- **THEN** a file next to it has the bytes from before, and the output names it

#### Scenario: The copy cannot be written
- **WHEN** the backup cannot be written
- **THEN** the settings file is unchanged, and the exit code is 1

#### Scenario: The disk gets full
- **WHEN** the copy can be written and the new settings cannot
- **THEN** the settings file is unchanged, and neither a copy nor a part of the new file is left

### Requirement: A settings file is replaced in one step
A changed settings file SHALL be there in full or as it was, with the rights and the owner that it had. While another
program keeps it from being replaced, `mctl` SHALL wait for some seconds at most, and then leave it as it was. When the file has changed between the read and the write
of `mctl`, nothing SHALL be written, and the message SHALL say to run the command again.

#### Scenario: The agent writes at the same moment
- **WHEN** another program changes the settings file after `mctl` has read it
- **THEN** the change of the other program is there, the file has no hook of m-control, and the exit code is 1

#### Scenario: Killed in the middle
- **WHEN** `mctl` is killed while it writes
- **THEN** the settings file is the old one or the new one, and never a part

### Requirement: A file that cannot be understood is left alone
`install` and `remove` SHALL change nothing, and exit with 1, when a settings file is not text in UTF-8, is not valid JSON,
which includes JSON with comments, is no object, has a `hooks` that is no object of lists, or has something that would not be
the same when it is written back. The message SHALL say which of these it is, and how to add or remove the hook by hand. It
SHALL quote nothing of the file.

#### Scenario: Comments
- **WHEN** the settings file is JSON with a comment in it
- **THEN** it is byte for byte as before, and the message says that it is not plain JSON

#### Scenario: Something that would not survive
- **WHEN** the settings have a name twice, a number with more digits than fit, or names that are numbers and would change
  their order
- **THEN** the file is byte for byte as before, and the message says what kind of thing it is

#### Scenario: One profile of two
- **WHEN** the file of one profile cannot be understood and the other one can
- **THEN** the other one is changed, the first is named by its label or its number, and the exit code is 1

### Requirement: A file that may not be replaced is left alone
`install` and `remove` SHALL change nothing, say why and how to do it by hand, and exit with 1, when a settings file cannot be
read, is protected against writing, is larger than a megabyte, or is a link to another file or a second name of one. A link in
the place of the config folder SHALL be no reason.

#### Scenario: A link
- **WHEN** `settings.json` is a link into a folder of the user's own settings
- **THEN** neither the link nor its target changes, and the message says that it is a link

#### Scenario: A folder that is a link
- **WHEN** the config folder is a link or a junction to another folder, and `settings.json` in it is a file
- **THEN** the hooks are installed in that file, and the link stays

#### Scenario: Protected
- **WHEN** nobody may write to `settings.json`, and the user may write to its folder
- **THEN** the file is as before, and the message says that it is protected

### Requirement: remove takes out what m-control wrote, also after an edit
`remove` SHALL take out every handler whose `args` start the program for hooks of m-control through its launcher, whatever
else the user changed in it. It SHALL then take out a group and an event that are empty, and `hooks` when it is empty, only when it has taken
something out of them.

#### Scenario: The user changed the time limit
- **WHEN** the user gave a handler of m-control another time limit, and runs `remove`
- **THEN** the handler is gone

#### Scenario: An empty list that was there before
- **WHEN** the settings have an event with an empty list that m-control never touched
- **THEN** it is there after `remove`

### Requirement: install puts an edited handler right and says so
When a handler of m-control differs from what `install` writes, stands in a group with more than handlers, is there twice, or
is for an event that is not used any more, `install` SHALL put that right, and SHALL say how many handlers it took out for
it. The order of the keys in a handler is no difference.

#### Scenario: An edited handler
- **WHEN** the user changed a handler of m-control and runs `install`
- **THEN** the handler is as `install` writes it, the backup has the edited one, and the output says that one was
  replaced

### Requirement: The hooks of agent-status are taken out
`install` and `remove` SHALL take out every handler whose command starts the session hook of `agent-status` and nothing
else, through the launcher or by a path into a checkout, and SHALL say how many.

#### Scenario: Hooks from before the installer
- **WHEN** the settings have the five hooks that `agent-status` wrote with a path into a checkout
- **THEN** after `install` none of them is there, and the hooks of m-control are

#### Scenario: A command that does more
- **WHEN** a command of the user runs the session hook of `agent-status` and a program of his own
- **THEN** it is left as it is

### Requirement: status says one word for each profile
`mctl hub hooks status` SHALL say for each config folder one of: not installed, installed, installed and not as this version
writes it, or why its settings cannot be read or understood. It SHALL add how many old hooks of `agent-status` are there, and
that the settings themselves switch every hook off, when they do. It SHALL say which file it is about, and the version of the
agent that the hooks need.

#### Scenario: Two profiles
- **WHEN** one profile has the hooks and another has none
- **THEN** the output has a line for each, with the label of the profile or its number

#### Scenario: Hooks are switched off
- **WHEN** the settings have the hooks and `disableAllHooks`
- **THEN** `status` says installed, and that no hook of these settings runs

### Requirement: A policy that blocks hooks is said, with what cannot be known
When a managed setting that m-control can see keeps Claude Code from running the hooks of a user, `status` SHALL say
"blocked by policy", which setting and where, and `install` SHALL change nothing, say the same and exit with 1. `remove`
SHALL work. Both `status` and `install` SHALL say that what they found is no proof, and why, with a policy and without one.

#### Scenario: Only managed hooks are allowed
- **WHEN** a managed setting allows managed hooks only, and the user runs `install`
- **THEN** no file changes, the message says that a policy blocks the hooks of a user, and the exit code is 1

#### Scenario: Nothing is seen
- **WHEN** no such setting is found and the hooks are installed
- **THEN** `status` says installed, and that it cannot see a policy of the server

#### Scenario: A place that cannot be read
- **WHEN** a place where a policy can be exists and cannot be read
- **THEN** `status` and `install` say so, and `install` goes on

### Requirement: A policy is looked for only when the user asks
Only `install` and `status` SHALL look for a policy, because that starts a program on Windows. `remove`, `mctl doctor` and the hub
SHALL not.

#### Scenario: remove
- **WHEN** the user runs `remove`
- **THEN** no program is started, and the registry is not read

### Requirement: An agent that is too old for a hook without a shell gets none
When every Claude Code that runs in a config folder is older than the version that starts a command without a shell,
`install` SHALL change nothing for that folder and say so. It SHALL start nothing to find out. When none runs there, it
cannot tell, and `install` goes on.

#### Scenario: An old Claude Code
- **WHEN** the only session that runs in the folder is of version 2.1.138
- **THEN** no file changes, and the message names the version that is needed

#### Scenario: A session from before an update
- **WHEN** one session of an old version runs in the folder and one of a new version
- **THEN** the hooks are installed

### Requirement: No output names a folder of the user
What these commands print SHALL name a profile by its label, or by the number of its entry in the config, and a file by
its name. It SHALL hold no path, no message of an error, which has one, and nothing that was read from a settings file. Of an
error it MAY name the code of the system. An entry to add by hand SHALL have a word in the place of the home folder.

#### Scenario: A profile with a label
- **WHEN** the commands run for a profile that the config calls "work"
- **THEN** the output says "work", and has no folder in it

#### Scenario: Whatever goes wrong
- **WHEN** the config or a settings file cannot be used, and it holds a name or a token
- **THEN** the output has neither of them, and no folder
