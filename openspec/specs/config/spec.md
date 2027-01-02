# Config v1

## Purpose
The settings of one user on one machine and, optionally, of one project: where they are, how the two are put
together, and which part of them a tool sees. The config can hold credentials, so this also says what must
never be shown.

## Requirements

### Requirement: The user config
The user config SHALL be the file `.m-control/config.json` in the user's home directory, which on Windows is
`USERPROFILE`.

#### Scenario: A setting for every project
- **WHEN** a value is set in the user config
- **THEN** it applies in whatever directory `mctl` is started

### Requirement: The project config
`mctl` SHALL put the file `.m-control/config.json` of the directory it is started in, when there is one, on
top of the user config. Without a user config it SHALL NOT read the project config.

#### Scenario: Both files exist
- **WHEN** both set the same key of a tool
- **THEN** the tool gets the value of the project

#### Scenario: Only the project config exists
- **WHEN** the user runs a tool and has no user config
- **THEN** `mctl` says that there is no config and starts nothing

### Requirement: Each file is checked by itself
Each of the two files SHALL be a JSON object with `configVersion` set to the number 1. A byte order mark at
its start is allowed. `mctl` SHALL refuse any other file before it puts the two together, with a message that
names the file.

#### Scenario: Another version in the project config
- **WHEN** the user config is valid and the project config has `configVersion` 2
- **THEN** `mctl run` starts nothing, and the message names the project config

#### Scenario: Saved with a byte order mark
- **WHEN** an editor has saved a valid config as UTF-8 with a byte order mark
- **THEN** the config is accepted

### Requirement: Sections of the wrong type are refused
`paths` and `runtimes` SHALL be objects, and `paths.toolsRoots` SHALL be an array of strings. Each may be
left out or be `null`, which counts as not set in that file. `mctl` SHALL refuse a file with anything else
there, with a message that names the key and the type found.

#### Scenario: One root without the array
- **WHEN** `paths.toolsRoots` is a string
- **THEN** the config is refused, and no directory is searched because of that string

#### Scenario: A section set to null
- **WHEN** `runtimes` is `null` in the user config and there is no project config
- **THEN** the config is accepted and the default commands are used

### Requirement: Refusing a config does not show its values
A message that refuses a config file, or an entry in `runtimes` that is blank or not a string, SHALL NOT
contain any value from it, except a number found as `configVersion`. It may give the position of a syntax
error and the type of a value. This does not cover other messages: a command in `runtimes` that cannot be
started is shown, and so are the tools roots.

#### Scenario: A token in the wrong place
- **WHEN** the config is not valid JSON because a token stands there without quotes
- **THEN** the message names the file, and no part of the token appears

#### Scenario: A command that does not exist
- **WHEN** `runtimes.node` is `no-such-node` and the user runs a node tool
- **THEN** the message shows `no-such-node`

### Requirement: Tool sections are merged key by key
In `tools`, each section that both files have SHALL be merged one level deep: a key of the project replaces
the same key of the user, with everything below it. The other keys of the user stay.

#### Scenario: One key replaced
- **WHEN** the user sets `tools.echo` to `{"a":1,"b":2}` and the project sets it to `{"b":3}`
- **THEN** the tool gets 1 for `echo.a` and 3 for `echo.b`

#### Scenario: A nested object is replaced whole
- **WHEN** the user sets `tools.echo.n` to `{"x":1,"y":2}` and the project sets it to `{"x":9}`
- **THEN** the tool gets `{"x":9}` for `echo.n`

### Requirement: Paths are replaced, runtimes are merged
A `paths` object in the project config SHALL replace the whole `paths` of the user, also when it names no
roots. `runtimes` SHALL be merged per runtime, the project winning. A runtime that the project sets to `null`
SHALL take the command of the user away, so the default is used. A whole `paths` or `runtimes` that is `null`
in the project SHALL keep that of the user.

#### Scenario: Roots of a project
- **WHEN** both files set `paths.toolsRoots`
- **THEN** only the roots of the project count

#### Scenario: One runtime in the project
- **WHEN** the user sets commands for `python` and `node`, and the project sets one for `python`
- **THEN** the command of the project is used for `python` and that of the user for `node`

#### Scenario: Back to the default in one project
- **WHEN** the user sets `runtimes.python` to `/x` and the project sets it to `null`
- **THEN** Python tools are started with the default command, not with `/x`

#### Scenario: The whole section is null
- **WHEN** the user sets `runtimes.python` to `/x` and the project sets `runtimes` to `null`
- **THEN** Python tools are started with `/x`

### Requirement: A project cannot hide a time limit with an unusable one
`timeouts.default` and each entry of `timeouts.tools` SHALL be merged on their own, the project winning. A
value of the project that is not a finite number above 0 SHALL count as not set, so the value of the user
stays. The same SHALL hold for a `timeouts` that is not an object.

#### Scenario: Zero in the project
- **WHEN** the user allows a tool 200000 ms and the project sets 0 for it
- **THEN** the tool has 200000 ms

### Requirement: The time budget of a run
The time budget of a run SHALL be the first usable value of: `timeouts.tools` for the tool's id, `timeoutMs`
in its manifest, `timeouts.default`, and 30000 ms. A value is usable when it is a finite number above 0. A
budget longer than about 24.8 days SHALL count as that long.

#### Scenario: The manifest and a default
- **WHEN** the manifest says 200000 and `timeouts.default` is 5000
- **THEN** the budget is 200000 ms

#### Scenario: A decision for this tool
- **WHEN** the manifest says 200000 and `timeouts.tools` has 1000 for the tool
- **THEN** the budget is 1000 ms

#### Scenario: Nothing usable
- **WHEN** no source has a usable value
- **THEN** the budget is 30000 ms

### Requirement: A tool sees only the keys it declares
`mctl` SHALL give a tool only the config keys that its manifest declares, as a flat map with the declared
path as the key and the value found under `tools` at that path. A declared key without a value SHALL be left
out. A missing required key SHALL NOT keep the tool from starting. `mctl` SHALL accept any section and key
under `tools`.

#### Scenario: Declared and not declared
- **WHEN** a manifest declares `echo.a`, and the config has `tools.echo` with `a` and `secret`
- **THEN** the tool gets a map with the key `echo.a` only

#### Scenario: A required key has no value
- **WHEN** a manifest requires a key that the config does not have
- **THEN** the tool is started without that key

### Requirement: Commands of runtimes can be replaced
An entry in the merged `runtimes` SHALL replace the command that starts tools of that runtime. With `null`
there, the default command is used. When the entry is blank or not a string, `mctl` SHALL NOT start a tool of that runtime and SHALL name the
entry. Tools of other runtimes SHALL NOT be affected.

#### Scenario: Another Python
- **WHEN** `runtimes.python` is `py`
- **THEN** Python tools are started with `py`

#### Scenario: A wrong entry for another runtime
- **WHEN** `runtimes.python` is an array and the user runs a node tool
- **THEN** the tool runs as usual

### Requirement: The user config names the profiles of an agent
The user config MAY have a section `agents`. For each agent it MAY have a list `profiles`, and each entry of that
list is one config folder of that agent: `dir` is its absolute path, and `label` is the word that the user gives it.
Both MAY be left out. An entry without `dir` SHALL stand for the usual folder of that agent, and one without `label`
SHALL have no label. `configVersion` SHALL stay 1.

#### Scenario: A second folder
- **WHEN** the user config has one entry for Claude Code with a `dir` and the label `work`
- **THEN** that folder is a profile of Claude Code with the label `work`

#### Scenario: A label for the usual folder
- **WHEN** an entry has the label `private` and no `dir`
- **THEN** the usual folder of that agent has the label `private`

#### Scenario: No section
- **WHEN** the config has no `agents`
- **THEN** nothing is different from a version that does not know the section

### Requirement: An empty part of the section counts as not set
A section, a list or a field that is `null`, an empty list, and a `label` that is empty or only spaces SHALL count as
not set.

#### Scenario: A label of spaces
- **WHEN** the `label` of an entry is three spaces
- **THEN** the entry counts, and has no label

### Requirement: Only the hub and doctor read the profiles, and only from the user config
The section `agents` SHALL count only in the user config. In a project config it SHALL be ignored. `mctl run` and
`mctl list` SHALL NOT look at it: whatever it holds SHALL NOT keep a tool from running. And a mistake in `paths`,
`runtimes` or any other section SHALL NOT keep the profiles from counting.

#### Scenario: A project config with profiles
- **WHEN** a project config has a section `agents`
- **THEN** no folder is read because of it

#### Scenario: A list that cannot be used, and a tool
- **WHEN** the list of profiles is wrong, and the user runs a tool
- **THEN** the tool runs as before

#### Scenario: A mistake in the part of the tools
- **WHEN** `paths.toolsRoots` is a string, and the config names two profiles
- **THEN** both profiles count, and only `mctl` refuses the config

### Requirement: What a version does not know does not hurt the rest
A version SHALL NOT judge the list of an agent that it does not read. A field of an entry that it does not know SHALL
be ignored, and the entry SHALL count without it.

#### Scenario: A list for an agent that is not read
- **WHEN** the config has a wrong list for an agent that this version does not read, and a right one for Claude Code
- **THEN** the profiles of Claude Code count

#### Scenario: A config of a newer version
- **WHEN** an entry has a field that this version does not know
- **THEN** the entry counts, without that field

### Requirement: What a list of profiles has to keep to
`profiles` SHALL be a list of objects. Each `dir` SHALL be a text with an absolute path, which on Windows begins with
the letter of a drive, a colon and a separator. Each `label` SHALL be a text. No two entries of one agent SHALL be the
same folder, where an entry without `dir` is the usual folder; a separator at the end, `/` for `\` on Windows, and the
case of the letters on Windows SHALL make no other folder.

#### Scenario: A path of a shell on Windows
- **WHEN** a `dir` on Windows is `/d/agents/work` or `\agents\work`
- **THEN** the list does not keep to the rules: such a path means another folder on each drive

#### Scenario: A path on another computer
- **WHEN** a `dir` on Windows is `\\server\agents\work`
- **THEN** the list does not keep to the rules, and nobody looks at that folder

#### Scenario: The usual folder twice
- **WHEN** one entry has no `dir`, and another one names `.claude` in the home folder
- **THEN** the list does not keep to the rules

### Requirement: The list of an agent is usable as a whole or not at all
When the list of an agent breaks a rule, no entry of it SHALL count. A message about that SHALL name the agent, the
number of the entry and the field, and SHALL NOT contain a value of the config.

#### Scenario: A relative path
- **WHEN** the second entry of Claude Code has `dir` set to `claude-work`
- **THEN** no entry counts, and the message names Claude Code, entry 2 and `dir`, and not the text `claude-work`

### Requirement: The user config names the screen of the window
The user config MAY have a section `window` with the field `screen`: the id of the model of a screen, such as `CRXED00`, or `none` for no window on
any screen. What is left out, `null` or only spaces SHALL count as not set. The name that the system gives a screen, such as `\\.\DISPLAY2`, SHALL
NOT be accepted, because it changes with the cable. `configVersion` SHALL stay 1.

#### Scenario: A screen
- **WHEN** `window.screen` is `DEL5678`
- **THEN** the window takes the screen of that model, in whatever order and with whatever cable the screens are attached

#### Scenario: No window
- **WHEN** `window.screen` is `none`
- **THEN** there is no window, and the installer does not ask for its download

#### Scenario: The name of a screen
- **WHEN** `window.screen` is `\\.\DISPLAY2`
- **THEN** there is no window, and the message names the key and what it may hold, and not its value

### Requirement: Only the window and what asks it read its screen
The section `window` SHALL count only in the user config. Whatever it holds SHALL NOT keep a tool, `mctl` or the hub from running. A config that
`mctl` refuses for another reason SHALL give no window, and the hub SHALL start at logon all the same.

#### Scenario: A mistake in the section
- **WHEN** `window` is a text, and the user runs a tool
- **THEN** the tool runs as before
