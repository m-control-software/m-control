# Spec Delta

## MODIFIED Requirements

### Requirement: The page of a demo hub carries that it is one
The hub SHALL write into the page whether it is a demo, where it writes its version, so that the page knows before it
is signed in. The title of the page and the name of the app in the manifest that it serves SHALL be "m-control demo", and
those of any other hub "m-control".

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in loads `/` of a demo hub
- **THEN** the page that it gets says that its hub is a demo, and the page of a hub without `--demo` says that it is
  not

#### Scenario: The manifest
- **WHEN** a browser asks a demo hub for the manifest that the page names
- **THEN** the name and the short name in it are "m-control demo", and everything else is as from any other hub

#### Scenario: The tab
- **WHEN** the page of a demo hub and that of a real one are open next to each other, signed in or not
- **THEN** the tab of the demo is titled "m-control demo", and the other one "m-control"
