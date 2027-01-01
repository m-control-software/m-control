# Spec Delta

## ADDED Requirements

### Requirement: The section Alerts sets the two limits of all screens
The section Alerts SHALL show the alert limit and the takeover limit that the hub has, each with a button for less and
one for more, and a wait bar that shows both. It SHALL say that it applies to all screens. A press SHALL change the
limit by one step, and the hub SHALL have the new limit. The chosen value SHALL be shown at once, and the wait bar of
the section SHALL follow it.

#### Scenario: A tap
- **WHEN** the hub says 10 and 30, and the user taps "more" in the row of the alert limit
- **THEN** the row says 15 min, the mark of the bar in the section moves, and the hub has the alert limit 15

#### Scenario: Another screen
- **WHEN** the section is open on two screens, and the user changes the takeover limit to 45 on one of them
- **THEN** the other one says 45 min within a second, without a reload

#### Scenario: By the keyboard alone
- **WHEN** the user moves to "more" of the takeover limit with the arrow keys and presses Enter three times
- **THEN** the hub has the takeover limit 45, and the focus is still on that button

#### Scenario: Taps in a row
- **WHEN** the user taps "more" three times faster than the hub answers
- **THEN** the row says 25 min after the third tap, and the hub ends with 25

### Requirement: A limit is chosen in steps, between its ends
A step SHALL be 5 minutes. The alert limit SHALL go from 5 minutes up to one step below the takeover limit, and the
takeover limit from one step above the alert limit up to 120 minutes. A button that would lead past that SHALL look
unavailable, SHALL do nothing, and SHALL keep the keyboard focus. A limit that is not on a step SHALL be shown as it
is, and a press SHALL lead to the next step.

#### Scenario: At the other limit
- **WHEN** the hub says 25 and 30
- **THEN** "more" of the alert limit and "less" of the takeover limit look unavailable, and a press changes nothing

#### Scenario: At the end
- **WHEN** the takeover limit is 120 minutes and the focus is on its "more"
- **THEN** a press changes nothing, and the focus stays on that button

#### Scenario: A limit from somewhere else
- **WHEN** the hub says an alert limit of 7
- **THEN** the row says 7 min, "less" leads to 5 and "more" to 10

### Requirement: The section shows what the hub has, and says when a change did not happen
After every answer of the hub the section SHALL show the limits of the hub. When two screens change the same limit at
the same moment, both SHALL end with the value of the hub. When a change was refused, failed or got no answer, both
rows SHALL show the values of the hub, and the section SHALL say in a sentence what happened.

#### Scenario: Two screens at the same moment
- **WHEN** one screen sets the alert limit to 15 and another one sets it to 20 at the same moment
- **THEN** both show the same value in the end, which is the one that the hub got last

#### Scenario: The limits would cross
- **WHEN** this screen shows 10 and 30, another screen has just set the takeover limit to 15, and the user here taps
  "more" of the alert limit before the page has heard of it
- **THEN** the row shows 10 min, and the section says that the limit was not changed and why

#### Scenario: A fault of the hub
- **WHEN** the hub answers a change with a fault
- **THEN** the row shows the value of the hub, and the section says that it could not be saved

### Requirement: The page asks for one change of the settings at a time
The page SHALL have one request for a change of the settings on its way at most, for both limits together, and SHALL
send what was chosen meanwhile after the answer. After a refusal, a fault or no answer it SHALL drop what was chosen
meanwhile. It SHALL NOT send a change again by itself.

#### Scenario: Both limits before the hub answers
- **WHEN** the hub says 10 and 30, and the user sets the alert limit to 25 and right after that taps "more" of the
  takeover limit twice, before the hub has answered
- **THEN** the hub ends with 25 and 40, and the page says nothing about another screen

#### Scenario: No answer
- **WHEN** the hub does not answer a change within two seconds, and the user has tapped once more meanwhile
- **THEN** the row shows the value of the hub, the section says that the hub did not answer, and nothing is sent any more

### Requirement: The limits cannot be changed while the hub does not answer
While the hub does not answer, both rows of the section Alerts SHALL look unavailable, SHALL do nothing and SHALL say
so, with the limits that were known last. They SHALL work again when the hub answers.

#### Scenario: The hub is stopped
- **WHEN** the section is open and the hub stops
- **THEN** both rows look unavailable and say that the hub does not answer, and a press sends nothing

#### Scenario: The hub is back
- **WHEN** the hub is started again
- **THEN** the rows work, and show what the hub has

### Requirement: The wait bars follow the limits of the hub
The wait bar of a tile SHALL be full when the wait is as long as the takeover limit of the hub, and SHALL have its mark
where the alert limit is. After a change of a limit every wait bar SHALL follow, on every screen, without a reload.

#### Scenario: The takeover limit is doubled
- **WHEN** a session has waited for 15 minutes, the limits are 10 and 30, and the takeover limit is set to 60
- **THEN** its bar goes from half to a quarter, and its mark from a third to a sixth

#### Scenario: On the other screen
- **WHEN** the alert limit is changed on one screen while another screen shows the board
- **THEN** the mark of every wait bar on the other screen moves within a second

### Requirement: The section promises no alert before one comes
As long as nothing raises an alert or takes over the screen, the section Alerts SHALL name its two rows by what the
limits do to the wait bars, and SHALL say in a sentence that no alert comes yet.

#### Scenario: Before the alerts
- **WHEN** the user opens the section Alerts
- **THEN** no text of it says that an alert will come or that the strip will be taken over, and one sentence says that
  no alert comes yet

### Requirement: Nothing of the section Alerts is cut in any font
In every window of at least 640 × 240 pixels and in every font, every text and every button of the section Alerts
SHALL be shown in full or be reached by scrolling the page of the section, with the longest value that can be chosen.
A button SHALL NOT move when its value gets longer, or when the section says what happened to a change. Where a row has
no room for its name and its buttons side by side, the buttons SHALL go below the name, and the name MAY break into
lines.

#### Scenario: The longest value
- **WHEN** the takeover limit is 120 minutes, in the widest font, in a window of 640 × 240
- **THEN** "120 min" and both buttons of its row are shown in full, and the buttons are where they were at 30 min

#### Scenario: On the strip
- **WHEN** the section is shown in a window of 2560 × 720
- **THEN** every button is at least as large as a finger needs, and nothing scrolls

### Requirement: The settings have a section for each thing that does something
The settings SHALL show their sections on the left and the page of one section on the right, with the lane beside
them in every layout. They SHALL have the sections Alerts, Appearance, Keyboard and About, each with an address of its
own, and SHALL show no section whose settings do nothing yet. Opening the settings SHALL show the first section. Every
section SHALL be reached and used by touch, by mouse and by the keyboard alone. A change SHALL apply at once, without a
button that saves it.

#### Scenario: The four sections
- **WHEN** the user opens the settings
- **THEN** the page lists Alerts, Appearance, Keyboard and About, marks the one that is open, and does not list Agents

#### Scenario: Alerts comes first
- **WHEN** the user opens the settings
- **THEN** Alerts is the first section of the list, and it is the one that is shown and marked

#### Scenario: A section by its address
- **WHEN** the user opens the address of the page with `#/settings/keyboard` at its end
- **THEN** the page shows the section Keyboard

#### Scenario: By the keyboard alone
- **WHEN** the user moves to "About" with the arrow keys and presses Enter
- **THEN** the page shows the section About

#### Scenario: A section that is scrolled away
- **WHEN** the window is 640 × 240, and the user presses the down arrow from the first section of the list on
- **THEN** the focus goes through all sections and then to "Close", and each one comes into view

#### Scenario: The lane stays
- **WHEN** a section is open on the strip, on the desktop or on the ultrawide
- **THEN** the lane is where it was and can be read

## REMOVED Requirements

### Requirement: The settings have a section for each thing that works
**Reason**: There are four sections now, and Alerts is the first. It is the requirement "The settings have a section for
each thing that does something" in this change, with every scenario of before.
**Migration**: None.
