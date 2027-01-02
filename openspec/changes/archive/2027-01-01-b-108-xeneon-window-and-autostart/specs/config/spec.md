# Spec Delta

## ADDED Requirements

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
