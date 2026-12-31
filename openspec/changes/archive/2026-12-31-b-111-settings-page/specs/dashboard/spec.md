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
its first frame.

#### Scenario: A theme, chosen and loaded again
- **WHEN** the user chooses the theme Pine and loads the page again
- **THEN** the page has the colours of Pine, and never had those of another theme on the way

#### Scenario: Two windows
- **WHEN** the page is open in two windows of one browser and the user chooses a theme in one
- **THEN** the other one has that theme too, without a reload

#### Scenario: Another browser
- **WHEN** the user chooses a theme, a font and reduced motion in one browser
- **THEN** the page in another browser is as it was

#### Scenario: Reduced motion
- **WHEN** the user chooses "Reduced"
- **THEN** nothing on the page moves any more

### Requirement: An open page changes its font only when all of the new one is there
A font that is chosen while a page is open SHALL be shown there only when the page has all of its files: for every
letter that the font has, and in both weights. Until then every text SHALL stay as it was, in every window of that
browser, and the page SHALL try again whenever the hub answers. Going back to a font that the page has had SHALL need
no file.

#### Scenario: A font
- **WHEN** the user chooses the font Atkinson
- **THEN** every text of the page is in that font, and none was shown in a third font or not at all meanwhile

#### Scenario: A font while the hub does not answer
- **WHEN** the user chooses a font whose files the page does not have yet, and the hub does not answer
- **THEN** every text stays as it was, in every window of that browser, and changes to the chosen font when the hub answers again

#### Scenario: Only some of the files come
- **WHEN** the user chooses a font, the letters of English come, and the ones that Polish has besides or one of the weights do not
- **THEN** every text stays as it was, also a name such as "Zażółć", until the rest has come

#### Scenario: Back to the font of before
- **WHEN** the user goes from Barlow to Inter Tight, and the hub hangs when he chooses Barlow again
- **THEN** every text is in Barlow at once

#### Scenario: The names in the list of the fonts
- **WHEN** the section Appearance is opened while the hub does not answer
- **THEN** the name of every font can be read, in the font of the page until its own is there

### Requirement: A page that is loaded gets all of its font by itself
The texts of a page that is loaded SHALL wait for the font of this screen. A letter whose file fails, or has not come
after some three seconds, SHALL be shown in a font of the system meanwhile. The page SHALL ask again for what is missing
whenever the hub answers, and SHALL show each letter in the font of this screen as soon as its file is there, without a
reload.

#### Scenario: All files come
- **WHEN** the user has chosen Atkinson and loads the page again
- **THEN** no text of the page was in another font on the way

#### Scenario: The hub goes away while the page is loaded
- **WHEN** the hub sends the page and stops before it has sent the files of its font, and is started again
- **THEN** the texts are in a font of the system meanwhile, and in the font of this screen within ten seconds after the hub answers, without a reload

#### Scenario: Only the letters of Polish are missing
- **WHEN** a page is loaded and only the file with the letters that Polish has besides fails
- **THEN** "Zażółć" is in two fonts until the hub answers the next time, and in the font of this screen after that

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
fonts with the name of each font, and SHALL say since when this browser is signed in and as which device, with the first
eight characters of its id, as `mctl hub devices` lists it. It SHALL do so whether the hub has a session or not. A
browser that is not signed in SHALL be told so there, and while the hub does not answer the section SHALL say that this
is not known.

#### Scenario: Which device
- **WHEN** two browsers are signed in at a hub, and the user looks at the section About of one
- **THEN** the id there is the beginning of exactly one line of `mctl hub devices`

#### Scenario: A hub with sessions
- **WHEN** a signed-in page of `mctl hub start --demo` shows the section About
- **THEN** the section says since when this browser is signed in and as which device

#### Scenario: The hub does not answer
- **WHEN** the hub is stopped while a page shows the section About
- **THEN** the section says that it is not known while the hub does not answer, and names no id

#### Scenario: Not signed in
- **WHEN** a browser that is not signed in shows the section About
- **THEN** the section says that this browser is not signed in, and names no id

### Requirement: Leaving the settings leads to where the user was
Esc, "Close" and the back button of the browser SHALL each lead from any section of the settings to the place that was
shown before the settings were opened, however many sections were opened meanwhile.

#### Scenario: Three sections and back
- **WHEN** the user opens the settings from the board, then Keyboard, then About, and presses the back button once
- **THEN** the page shows the board

### Requirement: The focus follows the settings
When the settings are opened, or another section of them, the keyboard focus SHALL be on the section that is open. When
they are left by Esc, by "Close" or by the back button, the focus SHALL be on the control that opens the settings. A
tab that the user pressed to leave them SHALL keep the focus. A notice that lies over the place SHALL keep it too, and
a page that is loaded SHALL set none.

#### Scenario: Esc and Enter
- **WHEN** the user presses Esc in the settings and then Enter
- **THEN** the page shows the board after the first key and the settings after the second

#### Scenario: A tab of the bar
- **WHEN** the settings are open and the user presses Enter on the tab "Agents"
- **THEN** the page shows the board, and the focus is on that tab

#### Scenario: The question mark inside of a section
- **WHEN** the focus is on a choice of Appearance and the user presses `?`
- **THEN** the page shows Keyboard, and the focus is on that section in the list

### Requirement: The page of a section can be read with the keyboard alone
In the page of a section, the up and down arrows SHALL first lead to its next control, which SHALL come into view as a
whole, and SHALL scroll the page where it has no further control that way and is not at its end. The page of a section
that scrolls and has no control SHALL be reached with the right arrow from the list of the sections; the up and down
arrows SHALL then scroll it and SHALL NOT leave it, and the left arrow SHALL lead out of it.

#### Scenario: A text without a control
- **WHEN** the section About is open in a window of 640 × 240, and the user presses the right arrow and then the down arrow until nothing moves any more
- **THEN** the last line of the section is in view

#### Scenario: From control to control
- **WHEN** the section Appearance is open in a window of 844 × 300, and the user presses the down arrow until nothing moves any more
- **THEN** each control that got the focus was in view as a whole, and the last line of the section is in view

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
- **THEN** the page of the section scrolls by a finger, by the wheel of a mouse and by the keyboard, and the sections, "Close" and the lane are in view

#### Scenario: The smallest window
- **WHEN** the section About is shown in a window of 640 × 240
- **THEN** "About" is marked and in view in the list of sections, "Close" is in view, and every value of the section can be read

#### Scenario: High contrast
- **WHEN** the theme High contrast is chosen
- **THEN** every choice of Appearance has a line around it, and the mark of the chosen theme does not touch its name

## MODIFIED Requirements

### Requirement: A place of the page has an address
Every place of the page SHALL have an address of its own, which differs from the address of the page only after `#`.
Opening that address SHALL lead to the place, and the back button of the browser SHALL lead to the place before. For
the back button the sections of the settings SHALL be one place. An address that names no place SHALL lead to a
statement that says so and offers the board.

#### Scenario: The settings by their address
- **WHEN** the user opens the address of the page with `#/settings` at its end
- **THEN** the page shows the settings

#### Scenario: Back
- **WHEN** the user goes from the board to the settings and presses the back button of the browser
- **THEN** the page shows the board

#### Scenario: No such place
- **WHEN** the user opens an address of the page that names no place
- **THEN** the page says that there is no such place, and one tap leads to the board

### Requirement: The page can be installed as an app
The page SHALL name a manifest with the name m-control, or "m-control demo" when its hub is a demo, and its icons, so that a browser which installs pages offers to
install it. No worker SHALL be registered for that. The installed app SHALL open the page of its hub in a window of its
own, and the colour that the page names for that window SHALL follow the brightness and the theme.

#### Scenario: Chrome is asked
- **WHEN** Chrome has loaded the page of a hub and is asked whether it can be installed
- **THEN** it names nothing that is in the way

#### Scenario: The window of the app
- **WHEN** the installed app runs and the user changes the brightness or the theme
- **THEN** the bar of its window changes with the page

#### Scenario: The app of a demo
- **WHEN** Chrome has loaded the page of a demo hub
- **THEN** it offers to install an app with the name "m-control demo"

## REMOVED Requirements

### Requirement: The page says which device it is
**Reason**: It was on the board, only while the hub had no session. The section About says it now, with sessions too.
**Migration**: "The page says what it is and which device it is". The board of a hub without a session still says that
this browser is signed in, without a day and an id.
