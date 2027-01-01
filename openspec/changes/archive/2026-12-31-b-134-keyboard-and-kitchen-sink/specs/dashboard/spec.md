# Spec: the dashboard

## ADDED Requirements

### Requirement: The ring of the keyboard focus is whole
Every control that has the keyboard focus SHALL have a ring around it or inside of its edge. In every place and every
window of at least 640 × 240 pixels, nothing SHALL cut that ring and nothing SHALL lie over it: no part of the page that
scrolls, not the edge of the window, no other control and no name that is shown in full.

#### Scenario: The list of the sections
- **WHEN** the first, a middle or the last section in the list of the settings gets the keyboard focus
- **THEN** its ring is shown on all four sides

#### Scenario: A tile at the edge of the window
- **WHEN** the last tile of the first row gets the keyboard focus on a strip
- **THEN** its ring is shown on all four sides

### Requirement: An open notice keeps the arrow keys
While a notice of the hub is open, the arrow keys SHALL lead only to its own controls and to those of the other open
notices, and where there is none that way they SHALL scroll the notices. The key `?` SHALL do nothing then.

#### Scenario: "Settings" is near
- **WHEN** a notice is open on a desktop, and the user presses each arrow key
- **THEN** the focus stays in the notice

### Requirement: The focus outlives a change of the layout
When the window gets a layout without the control that has the keyboard focus, the focus SHALL be on the control that
opens the settings. A page on which nobody had the focus SHALL give it to none.

#### Scenario: From a desktop to a strip
- **WHEN** "Settings" or the tab "Agents" in the bar has the focus and the window becomes a strip
- **THEN** the focus is on the control of the strip that opens the settings, and it is there also after the way back

### Requirement: Right leads from the sections into the page of the open one
From the list of the sections, the right arrow SHALL lead to a control of the page beside it, also when a control outside
of that page is nearer.

#### Scenario: A small window
- **WHEN** the section Appearance is open in a window of 640 × 480, where "Settings" in the bar is near, and the user presses the right arrow in the list of the sections
- **THEN** the focus is on a choice of Appearance

### Requirement: The made-up place shows whole pages too
The place at `#/kitchen-sink` SHALL also show whole pages, so that every part of the page is there: without a session,
with each notice and with all of them opened, with each reason why the page is not signed in, with each section of the
settings, and for an address that names no place. A click or a key on one of them SHALL do nothing.

#### Scenario: Without a sign-in
- **WHEN** a browser that is not signed in opens `#/kitchen-sink`
- **THEN** every section of the settings, the opened notices and the bar are shown, and a click on one of their controls changes nothing

## MODIFIED Requirements

### Requirement: The names in full stay in the window
The names that are shown in full SHALL be inside of the place of the board, in every window of at least 640 × 240 pixels,
and the page as a whole SHALL NOT scroll for them. When they are higher than that place they SHALL scroll in it. They SHALL be
below or above their tile where they have room, and otherwise beside it, and never over it.

#### Scenario: Two long names in the smallest window
- **WHEN** a tile with a long project and a long title gets the keyboard focus in a window of 640 × 240
- **THEN** both names are shown whole and inside of the window, for every tile of the board

#### Scenario: The time of the tile
- **WHEN** a tile with long names gets the keyboard focus in a window of 640 × 240, and the names have no room above or below it
- **THEN** they are beside the tile, and its status and its time can be read

### Requirement: A screen has its own theme, font and motion
The user SHALL be able to choose one of the themes and one of the fonts of the design, and between full and reduced
motion. A theme and a motion SHALL apply at once, and a font as soon as the page has its files. Each choice SHALL apply
to this browser only, SHALL be kept in the storage of the browser, and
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
