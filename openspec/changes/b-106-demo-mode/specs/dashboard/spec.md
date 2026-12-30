# Spec Delta

## ADDED Requirements

### Requirement: The page of a demo says so all the time
A page whose hub is a demo SHALL show a label that says so, and the mark around the screen that the design has for it,
in every layout, in both modes of every theme, in a low window, before and after the sign-in, and while the hub does
not answer. Nothing on the page SHALL hide or cover either, and they SHALL move and cover nothing that the page of a
real hub shows. The page of a hub that is no demo SHALL show neither.

#### Scenario: Before the sign-in
- **WHEN** a browser that is not signed in loads the page of a demo hub
- **THEN** the label is shown

#### Scenario: Signed in, in every layout
- **WHEN** a signed-in page of a demo hub is shown as strip, desktop and ultrawide, and in a window of 844 × 300
- **THEN** the label and the mark are shown in each

#### Scenario: The demo hub has stopped
- **WHEN** the demo hub stops while its page is open
- **THEN** the page says that the hub does not answer, and the label is still shown

#### Scenario: A real hub
- **WHEN** a browser loads the page of a hub that was started without `--demo`
- **THEN** no label and no mark is shown

### Requirement: The stream decides whether the page is one of a demo
The page SHALL take from what the hub wrote into it whether its hub is a demo, and from `demo` of `start` as soon as it
has one, which then decides.

#### Scenario: Behind a dev server
- **WHEN** a page from a dev server is signed in to a demo hub
- **THEN** the label is shown as soon as the page has the first message of the stream

### Requirement: The page of a demo names the commands of the demo
Where the page of a demo hub names a command of `mctl hub`, it SHALL name it with `--demo`.

#### Scenario: Not signed in
- **WHEN** a browser that is not signed in loads the page of a demo hub
- **THEN** the page names `mctl hub open --demo`
