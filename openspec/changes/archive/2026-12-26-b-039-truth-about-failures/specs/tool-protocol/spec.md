# Spec Delta

## MODIFIED Requirements

### Requirement: Events are passed on in order, and other output is skipped
`mctl` SHALL pass on the events of a tool in the order of arrival. It SHALL skip a line that is not a JSON
object with a text `type`, `ts` and `toolId` and a `payload`, with a warning on standard error, and the run
SHALL go on. Empty lines are skipped without a warning.

#### Scenario: Plain text on standard output
- **WHEN** a tool prints the line `hello` and then a `result`
- **THEN** a warning about the line appears on standard error
- **AND** the run succeeds with that `result`

#### Scenario: The last line has no line break
- **WHEN** a tool exits right after a `result` without a line break at its end
- **THEN** the `result` is passed on

## ADDED Requirements

### Requirement: An event whose payload is not an object is skipped
`mctl` SHALL skip a `started`, `log` or `error` event whose payload is not an object, such as `null`, a text or a
list, like any other line of the wrong shape: with a warning on standard error, and the run SHALL go on. A skipped
`error` does not count as one. What happens when the fields inside such an object break the requirement "Payloads"
is not specified.

#### Scenario: A log event without a payload
- **WHEN** a tool sends a `log` event with the payload `null`, then a `result`, and exits with 0
- **THEN** a warning about the event appears on standard error
- **AND** the run succeeds with that `result`

#### Scenario: An error event without a payload
- **WHEN** a tool sends an `error` event with the payload `null` and exits with 1
- **THEN** a warning about the event appears on standard error
- **AND** the run ends as for a tool that sent no `error`: with an `error` with the code `TOOL_CRASH`

### Requirement: A request that cannot be read is not quoted
The request holds the config of the tool, which can have tokens. When a tool cannot read its request as JSON,
it SHALL say so in an `error` with `recoverable` false, and neither its events nor its standard error SHALL
contain any part of the request. The message may give the position of the fault.

#### Scenario: A token in the broken place
- **WHEN** the request is not valid JSON because a token stands there without quotes, at its start, in its
  middle or at its end
- **THEN** the tool sends an `error` with `recoverable` false, and no part of the token appears

#### Scenario: Bytes that are not text
- **WHEN** the request has bytes that are not valid UTF-8, and the tool refuses it because of them
- **THEN** the tool sends an `error` with `recoverable` false, and no part of the request appears

### Requirement: A tool ends only when its output has been taken
A tool SHALL NOT end before everything that it wrote to standard output has been taken, however slowly that is
read. This SHALL hold after a `result` and after an `error`.

#### Scenario: A large result and a slow reader
- **WHEN** a tool sends a `result` of 1 MB, and nobody reads its output for a second
- **THEN** the whole `result` arrives, and the exit code is 0

#### Scenario: A large error and a slow reader
- **WHEN** a tool sends a lot of output that ends in an `error`, and nobody reads it for a second
- **THEN** all of it arrives, and the exit code is not 0
