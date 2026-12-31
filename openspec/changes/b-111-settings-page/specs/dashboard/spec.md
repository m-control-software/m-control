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
SHALL apply to every window of that browser without a reload. A page that is loaded SHALL show the chosen theme from
its first frame, and its text never in another font than the chosen one.

#### Scenario: A theme, chosen and loaded again
- **WHEN** the user chooses the theme Pine and loads the page again
- **THEN** the page has the colours of Pine, and never had those of another theme on the way

#### Scenario: A font
- **WHEN** the user chooses the font Atkinson
- **THEN** every text of the page is in that font, and none was shown in a third font or not at all meanwhile

#### Scenario: A font while the hub does not answer
- **WHEN** the user chooses a font whose files the page does not have yet, and the hub does not answer
- **THEN** every text stays as it was, in every window of that browser, and changes to the chosen font when the hub answers again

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
The section Keyboard SHALL list the keys of the page with what each does, and every key of that list SHALL do what
its line says. The key `?` SHALL open that list from every place of the page, except while the user types a text and
while something lies over the board.

#### Scenario: Every listed key works
- **WHEN** the user presses a key of the list
- **THEN** the page does what the line of that key says

#### Scenario: The question mark
- **WHEN** the page shows the board and the user presses `?`
- **THEN** the page shows the section Keyboard

#### Scenario: Under a notice
- **WHEN** a notice of the hub is open and the user presses `?`
- **THEN** the notice stays, and the place below it is the one it was

### Requirement: The page says what it is and which device it is
The section About SHALL show the version of the page, SHALL name the licence of m-control and the licence of its
fonts with the name of each font, and SHALL say since when this browser is signed in and as which device, with the id
that `mctl hub devices` lists. A browser that is not signed in SHALL be told so there.

#### Scenario: Which device
- **WHEN** a browser that is signed in shows the section About
- **THEN** the section names the id under which `mctl hub devices` lists that browser

#### Scenario: Not signed in
- **WHEN** a browser that is not signed in shows the section About
- **THEN** the section says that this browser is not signed in, and names no id

### Requirement: Leaving the settings leads to where the user was
The back button of the browser SHALL lead from any section of the settings to the place that was shown before the
settings were opened, however many sections were opened meanwhile.

#### Scenario: Three sections and back
- **WHEN** the user opens the settings from the board, then Keyboard, then About, and presses the back button once
- **THEN** the page shows the board

### Requirement: The focus follows the settings
When the settings are opened, the keyboard focus SHALL be on the section that is open. When they are left by Esc, by
"Close" or by the back button, the focus SHALL be on the control that opens the settings. A control that is still
shown after a change of place SHALL keep the focus, and when the control that had it is gone, the focus SHALL be on
the section that is open.

#### Scenario: Esc and Enter
- **WHEN** the user presses Esc in the settings and then Enter
- **THEN** the page shows the board after the first key and the settings after the second

#### Scenario: A tab of the bar
- **WHEN** the settings are open and the user presses Enter on the tab "Agents"
- **THEN** the page shows the board, and the focus is on that tab

#### Scenario: The question mark inside of a section
- **WHEN** the focus is on a choice of Appearance and the user presses `?`
- **THEN** the page shows Keyboard, and the focus is on that section in the list

### Requirement: Nothing of the settings is cut in any font
In every font that can be chosen and in every layout, down to a window of 640 × 240 pixels, no heading, name or
control of the settings SHALL be cut, covered or outside of its part, and no control SHALL be lower than a finger
needs. A choice SHALL look like a control in every theme, chosen or not. What has no room SHALL scroll inside of the
page of the section, or inside of the list of sections, and the open section and the control that closes the settings
SHALL stay in view.

#### Scenario: The heading in a wide font
- **WHEN** the section Appearance is shown in a window of 640 × 240 in Inter Tight, Atkinson or Sofia Sans
- **THEN** the heading "Appearance" is shown in full

#### Scenario: A low window
- **WHEN** the section Appearance is shown in a window of 844 × 300
- **THEN** the page of the section scrolls, and the sections, "Close" and the lane are in view

#### Scenario: The smallest window
- **WHEN** the section About is shown in a window of 640 × 240
- **THEN** "About" is marked and in view in the list of sections, "Close" is in view, and every value of the section can be read

#### Scenario: High contrast
- **WHEN** the theme High contrast is chosen
- **THEN** every choice of Appearance has a line around it, and the mark of the chosen theme does not touch its name
