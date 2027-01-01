# Tool discovery

## Purpose
How `mctl` finds tools: where it looks, what counts as a tool, and what happens to a tool that it cannot use.
There is no registration step, so adding or removing a folder is enough.

## Requirements

### Requirement: A folder with a manifest is a tool
Every folder at or below a tools root that holds a `manifest.json` SHALL be a tool, at any depth. A new tool
SHALL be found by the next command without being registered. This spec does not cover links to folders.

#### Scenario: Tools at different depths
- **WHEN** a root has manifests in `a/tool-one` and in `b/c/tool-two`
- **THEN** both tools are found

### Requirement: What is inside a tool belongs to the tool
`mctl` SHALL NOT look for tools below a folder that holds a `manifest.json`, also when that manifest is not
valid.

#### Scenario: A browser extension inside a tool
- **WHEN** a tool has a subfolder with a `manifest.json` of a browser extension
- **THEN** only the tool is found, and nothing is reported about the other file

### Requirement: The tools that belong to mctl come first
The tools roots SHALL be the tools that belong to the running `mctl`, followed by `paths.toolsRoots` of the
config in their order. An `mctl` of a checkout has the tools of that checkout; an installed one has those that
were installed with it (see `installation`).

#### Scenario: A personal root next to the own tools
- **WHEN** the config names a root with the tool `mine`
- **THEN** `mine` is found, and so are the tools that belong to `mctl`

#### Scenario: A checkout next to an installed copy
- **WHEN** `mctl` runs from a checkout on a machine that also has an installed one
- **THEN** it uses the tools of the checkout

#### Scenario: No root in the config
- **WHEN** there is no config, or `paths.toolsRoots` is an empty array
- **THEN** the tools that belong to `mctl` are found

### Requirement: The variable replaces all other roots
When the environment variable `M_CONTROL_TOOLS_ROOT` names a root, `mctl` SHALL look only there: neither the
tools that belong to `mctl` nor `paths.toolsRoots` SHALL be used. A blank variable counts as not set.

#### Scenario: The variable and the config
- **WHEN** both name a root
- **THEN** only the tools below the root in the variable are found

### Requirement: The variable can name several roots
`M_CONTROL_TOOLS_ROOT` SHALL hold one or more paths, joined by the path separator of the system: `;` on
Windows and `:` elsewhere. Blank parts SHALL be ignored, and a relative path SHALL start at the directory
`mctl` is started in.

#### Scenario: Two roots
- **WHEN** the variable names two roots with one tool each
- **THEN** both tools are found

### Requirement: One directory counts once
Two roots that differ only in the direction of slashes, a slash at the end or `.` segments SHALL count as
one, and on Windows also two that differ only in case.

#### Scenario: The same root twice
- **WHEN** the config has a root once with and once without a slash at its end
- **THEN** each of its tools is found once, and no duplicate is reported

### Requirement: A root that does not exist is empty
`mctl` SHALL treat a root that does not exist as one without tools. It SHALL skip a root that is not a directory
in the same way, but with a warning on standard error that names it. Neither SHALL end the command.

#### Scenario: One of two roots is gone
- **WHEN** two roots are set and the first does not exist
- **THEN** the tools of the second are found

#### Scenario: A root is a file
- **WHEN** two roots are set and the first is the path of a file
- **THEN** the tools of the second can be listed and run
- **AND** a warning on standard error names the first

#### Scenario: The only root is a file
- **WHEN** the user runs `mctl list` and the only root is the path of a file
- **THEN** the warning names it, no tool is listed, and the exit code is 0

### Requirement: An invalid manifest does not hide other tools
`mctl` SHALL skip a tool whose manifest is not accepted, report the file and the reason, and go on with the
other tools.

#### Scenario: One broken manifest
- **WHEN** one manifest is not valid JSON and another is valid
- **THEN** the valid tool can be listed and run
- **AND** a warning on standard error names the other file

### Requirement: The first root wins a duplicate id
When tools in different roots have the same id, `mctl` SHALL use the one from the root that comes first and
report the other. So a tool of the user cannot replace one that belongs to `mctl`.

#### Scenario: The same id in two roots
- **WHEN** two roots each have a tool with the id `dup`
- **THEN** `dup` is the tool of the first root
- **AND** a warning on standard error names the manifest in the second

#### Scenario: The id of a tool that belongs to mctl
- **WHEN** a root in the config has a tool with the id `hello-world`
- **THEN** `hello-world` is the tool that belongs to `mctl`
- **AND** a warning on standard error names the manifest in the config's root
