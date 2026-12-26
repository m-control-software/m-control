# Spec Delta

## Purpose
What `agent-status` says when something goes wrong: a source that cannot be trusted, an option that cannot be used,
settings that cannot be changed. The README of the tool has the rest: sources, statuses, options and config.

## ADDED Requirements

### Requirement: An answer of the wrong form is a failed source
`agent-status` SHALL report the source `cursor` or `copilot` as failed when the service answers with
anything but the list of entries that its API promises, where each entry is an object. The other sources SHALL
still report. The reason SHALL be in the tool's own words, without any part of the answer.

#### Scenario: Text in place of the list
- **WHEN** the service answers with HTTP 200 and the JSON `"maintenance"`, `42`, `null`, `{}` or
  `{"agents":"x"}`
- **THEN** that source is failed, with a reason that does not quote the answer
- **AND** the run ends with a `result` that has the other sources

#### Scenario: Nothing is waiting
- **WHEN** the service answers with an empty list
- **THEN** the source is not failed and has no entries

### Requirement: An odd field costs only itself
When a name, a title or another field of one entry in such an answer is not a text, `agent-status` SHALL show the
entry without it, with a general title in place of a missing one. The source SHALL NOT fail because of it, and
the other entries stay.

#### Scenario: An object as the name
- **WHEN** one of two entries has an object as its name
- **THEN** both are listed, that one with a general title, and the source is not failed

### Requirement: The time window is a number of hours above 0
`maxAgeHours` SHALL be a number above 0. Any other value, also an empty one, SHALL end the run with a recoverable
`error` with the code `BAD_INPUT` that names the option. Without the option, the window is 24 hours.

#### Scenario: A window that would hide everything
- **WHEN** the user passes `maxAgeHours=0`, `maxAgeHours=-1`, `maxAgeHours=` or `maxAgeHours=day`
- **THEN** the run ends with the `error` `BAD_INPUT`, and no list is shown

### Requirement: Setup says why it cannot use the settings
`setup=claude-hooks` SHALL tell a settings file of Claude Code that cannot be read from one that is not valid JSON.
It SHALL name the file, quote nothing from it and change nothing.

#### Scenario: The file cannot be read
- **WHEN** the settings file exists and reading it fails
- **THEN** the message says that it cannot be read, and not that the JSON is not valid

#### Scenario: The file is not JSON
- **WHEN** the settings file has a syntax error
- **THEN** the message says that it is not valid JSON
