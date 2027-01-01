# Tool manifest v1

## Purpose
What the `manifest.json` of a tool says and which manifests `mctl` accepts. The manifest is all that `mctl`
knows about a tool before it runs it: its id, how to start it, which settings it may see and how long it may
take. What happens to a manifest that is not accepted is in `tool-discovery`.

## Requirements

### Requirement: Required fields
A manifest SHALL be a JSON object with `manifestVersion`, `id`, `version`, `name`, `description`, `runtime`
and `entry`. All of them except `manifestVersion` SHALL be strings. `mctl` SHALL NOT accept a manifest in
which one is missing or has another type.

#### Scenario: The smallest manifest
- **WHEN** a manifest has these seven fields with valid values and nothing else
- **THEN** it is accepted

#### Scenario: A field is missing
- **WHEN** a manifest has no `description`
- **THEN** it is not accepted, and the reason names the field

### Requirement: A byte order mark is allowed
`mctl` SHALL read a manifest that starts with a UTF-8 byte order mark like the same manifest without one.

#### Scenario: Saved with a byte order mark
- **WHEN** Windows PowerShell 5.1 or an editor has saved a valid manifest as UTF-8 with a byte order mark
- **THEN** the manifest is accepted, and the tool can be listed and run

#### Scenario: Another fault in a file with the mark
- **WHEN** a manifest starts with a byte order mark and has no `description`
- **THEN** it is not accepted, and the reason names the field, not the mark

### Requirement: Manifest version
`manifestVersion` SHALL be the number 1. `mctl` SHALL NOT accept any other value.

#### Scenario: A newer version
- **WHEN** `manifestVersion` is 2
- **THEN** the manifest is not accepted, and the reason names the version found and the one supported

#### Scenario: The version as text
- **WHEN** `manifestVersion` is `"1"`
- **THEN** the manifest is not accepted

### Requirement: The id is kebab-case
`id` SHALL consist of lower-case letters and digits, in groups joined by single hyphens. A tool is known by
its `id` alone; the name of its folder has no meaning to `mctl`.

#### Scenario: Another spelling
- **WHEN** `id` is `Demo`, `demo_tool` or `demo-`
- **THEN** the manifest is not accepted

#### Scenario: The folder has another name
- **WHEN** the folder `demo` holds a manifest with the id `other-name`
- **THEN** the tool is listed and run as `other-name`

### Requirement: The runtime decides how the tool is started
`runtime` SHALL be `node`, `python`, `powershell` or `dotnet`. Unless the config says otherwise, `mctl` SHALL
start a `node` tool with the Node.js that runs `mctl`; `python` with `python` on Windows and `python3`
elsewhere; `powershell` with Windows PowerShell on Windows and `pwsh` elsewhere, without a profile; and
`dotnet` with the `dotnet` command for a `.dll` and directly for anything else.

#### Scenario: A Python tool
- **WHEN** a tool with the runtime `python` runs on Linux
- **THEN** it is started with `python3`

#### Scenario: An unknown runtime
- **WHEN** `runtime` is `ruby`
- **THEN** the manifest is not accepted

### Requirement: The entry is relative to the manifest
`entry` SHALL be the path of the file to start, relative to the folder of the manifest. `mctl` SHALL NOT
check that the file exists before it runs the tool.

#### Scenario: mctl is started somewhere else
- **WHEN** the entry is `index.js` and `mctl` is started in another directory
- **THEN** the `index.js` next to the manifest is started

#### Scenario: The entry of a node tool does not exist
- **WHEN** a tool with the runtime `node` names a file that does not exist
- **THEN** the tool is listed
- **AND** running it ends as a crash

### Requirement: Config keys are declared
`requiredConfig` and `optionalConfig` SHALL each be left out or be an array of strings. Each string is a path
with dots into the `tools` section of the config, such as `azdo.token`.

#### Scenario: One key without the array
- **WHEN** `requiredConfig` is the string `azdo.token`
- **THEN** the manifest is not accepted

#### Scenario: No keys
- **WHEN** a manifest has neither field
- **THEN** it is accepted

### Requirement: A tool can declare its time budget
`timeoutMs` SHALL be left out or be a number of milliseconds that is finite and above 0.

#### Scenario: A budget that no run can use
- **WHEN** `timeoutMs` is 0, negative or the string `1000`
- **THEN** the manifest is not accepted

### Requirement: Tags are strings
`tags` SHALL be left out or be an array of strings.

#### Scenario: Tags of another type
- **WHEN** `tags` is the string `media` or the array `[1]`
- **THEN** the manifest is not accepted

### Requirement: Unknown fields are accepted
`mctl` SHALL accept a manifest with fields that it does not know, and SHALL ignore them.

#### Scenario: A field from somewhere else
- **WHEN** a valid manifest also has `$schema` and `extra`
- **THEN** it is accepted

### Requirement: The JSON Schema has the same rules
The JSON Schema of the manifest SHALL apply the rules of this spec to the fields that it names, so that an
editor shows the same faults as `mctl`. Its only other rule SHALL be that `$schema` is a string.

#### Scenario: The same answer
- **WHEN** a manifest has an `id`, `runtime` or `timeoutMs` that this spec does not allow
- **THEN** both the schema and `mctl` refuse it
