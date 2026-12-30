# Spec Delta

## ADDED Requirements

### Requirement: The settings have a section for each thing that works
The settings SHALL show their sections on the left and the page of one section on the right, with the lane beside
them in every layout. They SHALL have the sections Appearance, Keyboard and About, each with an address of its own, and
SHALL show no section whose settings do nothing yet. Every section SHALL be reached and used by touch, by mouse and by
the keyboard alone. A change SHALL apply at once, without a button that saves it.

#### Scenario: The three sections
- **WHEN** the user opens the settings
- **THEN** the page lists Appearance, Keyboard and About, marks the one that is open, and lists neither Alerts nor Agents

#### Scenario: A section by its address
- **WHEN** the user opens the address of the page with `#/settings/keyboard` at its end
- **THEN** the page shows the section Keyboard

#### Scenario: By the keyboard alone
- **WHEN** the user moves to "About" with the arrow keys and presses Enter
- **THEN** the page shows the section About

#### Scenario: The lane stays
- **WHEN** a section is open on the strip, on the desktop or on the ultrawide
- **THEN** the lane is where it was and can be read

### Requirement: A screen has its own theme, font and motion
The user SHALL be able to choose one of the themes and one of the fonts of the design, and between full and reduced
motion. Each choice SHALL apply at once and to this browser only, SHALL be kept in the storage of the browser, and
SHALL apply to every window of that browser without a reload. A page that is loaded SHALL show the chosen theme and
font from its first frame.

#### Scenario: A theme, chosen and loaded again
- **WHEN** the user chooses the theme Pine and loads the page again
- **THEN** the page has the colours of Pine, and never had those of another theme on the way

#### Scenario: A font
- **WHEN** the user chooses the font Atkinson
- **THEN** every text of the page is in that font at once, and none was shown in a third font meanwhile

#### Scenario: Two windows
- **WHEN** the page is open in two windows of one browser and the user chooses a theme in one
- **THEN** the other one has that theme too, without a reload

#### Scenario: Another browser
- **WHEN** the user chooses a theme, a font and reduced motion in one browser
- **THEN** the page in another browser is as it was

#### Scenario: Reduced motion
- **WHEN** the user chooses "Reduced"
- **THEN** nothing on the page moves any more

### Requirement: A choice of the look never claims more than is true
While the system asks for less motion, nothing SHALL move with either choice, and the page SHALL say so next to the
choice. A value in the storage that the page does not know SHALL count as the default, and SHALL not be replaced until
the user chooses.

#### Scenario: A system that asks for less motion
- **WHEN** the system asks for less motion and "Full" is chosen
- **THEN** nothing moves, and the page says under the choice that the system asks for it

#### Scenario: A value of a newer page
- **WHEN** the entry in the storage names a theme that this page does not know
- **THEN** the page shows the default theme, leaves the entry as it is, and the browser reports nothing

### Requirement: The page lists the keys that work
The section Keyboard SHALL list every key that does something on the page, with what it does, and no key that does
nothing yet. The key `?` SHALL open that list from every place of the page, except while the user types a text.

#### Scenario: Every listed key works
- **WHEN** the user presses a key of the list
- **THEN** the page does what the line of that key says

#### Scenario: The question mark
- **WHEN** the page shows the board and the user presses `?`
- **THEN** the page shows the section Keyboard

### Requirement: The page says what it is made of
The section About SHALL show the version that the shell shows and the version of the contract, SHALL name the licence
of m-control, of its fonts and of the code that the page contains, and SHALL show the texts of those licences inside
of the page, so that a screen without an address bar can read them and come back.

#### Scenario: The texts
- **WHEN** the user taps "Show the licences"
- **THEN** the page shows the licence of m-control, the licence of the fonts with the copyright line of each font, and the licences of the code in the page

#### Scenario: Back from the texts
- **WHEN** the texts are shown and the user presses Esc or the back button
- **THEN** the page shows the place before, and no other window or tab was opened

### Requirement: The focus follows the settings
When the settings are opened, the keyboard focus SHALL be on the section that is open. When they are left, by Esc, by
"Close", by the back button or by a tab of the bar, the focus SHALL be on the control that opens the settings.

#### Scenario: Esc and Enter
- **WHEN** the user presses Esc in the settings and then Enter
- **THEN** the page shows the board after the first key and the settings after the second

### Requirement: Nothing of the settings is cut in any font
In every font that can be chosen and in every layout, down to a window of 640 × 240 pixels, no heading, name or
control of the settings SHALL be cut, covered or outside of its part, and no control SHALL be lower than a finger
needs. What has no room SHALL scroll inside of the page of the section, and the control that closes the settings SHALL
stay in view.

#### Scenario: The heading in a wide font
- **WHEN** the section Appearance is shown in a window of 640 × 240 in Inter Tight, Atkinson or Sofia Sans
- **THEN** the heading "Appearance" is shown in full

#### Scenario: A low window
- **WHEN** the section Appearance is shown in a window of 844 × 300
- **THEN** the page of the section scrolls, and the sections, "Close" and the lane are in view
