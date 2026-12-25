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

### Requirement: One source decides the tools roots
The tools roots SHALL come from the first of these sources that names any: the environment variable
`M_CONTROL_TOOLS_ROOT`, `paths.toolsRoots` in the config, and the tools of the checkout when `mctl` runs from
one. The sources SHALL NOT be combined.

#### Scenario: The variable and the config
- **WHEN** both name a root
- **THEN** only the tools below the root in the variable are found

#### Scenario: Neither names a root
- **WHEN** the variable is empty, `paths.toolsRoots` is an empty array, and `mctl` runs from a checkout
- **THEN** the tools of the checkout are found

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
`mctl` SHALL treat a root that does not exist as one without tools. A root that is not a directory SHALL end
the command with exit code 1.

#### Scenario: One of two roots is gone
- **WHEN** two roots are set and the first does not exist
- **THEN** the tools of the second are found

#### Scenario: A root is a file
- **WHEN** a root is the path of a file
- **THEN** the command ends with exit code 1

### Requirement: An invalid manifest does not hide other tools
`mctl` SHALL skip a tool whose manifest is not accepted, report the file and the reason, and go on with the
other tools.

#### Scenario: One broken manifest
- **WHEN** one manifest is not valid JSON and another is valid
- **THEN** the valid tool can be listed and run
- **AND** a warning on standard error names the other file

### Requirement: The first root wins a duplicate id
When tools in different roots have the same id, `mctl` SHALL use the one from the root that comes first and
report the other.

#### Scenario: The same id in two roots
- **WHEN** two roots each have a tool with the id `dup`
- **THEN** `dup` is the tool of the first root
- **AND** a warning on standard error names the manifest in the second
