# Spec Delta

## MODIFIED Requirements

### Requirement: The page can be installed as an app
The page SHALL name a manifest with the name m-control, or "m-control demo" when its hub is a demo, and its icons, so that a browser which installs pages offers to
install it. No worker SHALL be registered for that. The installed app SHALL open the page of its hub in a window of its
own, and the colour that the page names for that window SHALL follow the brightness.

#### Scenario: Chrome is asked
- **WHEN** Chrome has loaded the page of a hub and is asked whether it can be installed
- **THEN** it names nothing that is in the way

#### Scenario: The window of the app
- **WHEN** the installed app runs and the user changes the brightness
- **THEN** the bar of its window changes with the page

#### Scenario: The app of a demo
- **WHEN** Chrome has loaded the page of a demo hub
- **THEN** it offers to install an app with the name "m-control demo"

## ADDED Requirements

### Requirement: The page of a demo calls its sessions made up
Where the page of a demo hub says how many sessions there are, it SHALL call them made up. The page of another hub SHALL
NOT.

#### Scenario: How many sessions
- **WHEN** a signed-in page of a demo hub has eight sessions, or one
- **THEN** it says "8 made-up sessions", or "1 made-up session"
