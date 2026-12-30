# Spec Delta

## MODIFIED Requirements

### Requirement: A hub without its list of devices is told by what the page can know
A hub that could not open its list of devices knows no browser, so no page gets that notice, and a browser that was
removed is answered in the same way. A page with a credential that the hub does not know SHALL say that this browser
was signed in before, name both reasons, and name the command that says whether the list is the reason and the one
that signs it in.

#### Scenario: The list could not be opened
- **WHEN** the hub was started while its list of devices could not be opened, and a browser that was signed in loads
  the page
- **THEN** the page says that it is not signed in, that it was before, and which command says why

#### Scenario: The browser was removed
- **WHEN** a browser with the page open is removed with `mctl hub devices remove`
- **THEN** within a second the page says that it is not signed in, that it was before, and that it may have been
  removed, and it shows nothing of the board

## ADDED Requirements

### Requirement: A device that is gone leaves the page
When the stream says that a device is gone, the page SHALL not count or show it any more, without a reload.

#### Scenario: Another browser is removed
- **WHEN** the page says that the hub knows three devices, and one of the others is removed
- **THEN** the page says two

### Requirement: The page says which device it is
A page that is signed in SHALL show the first eight characters of the id of its device, as `mctl hub devices` lists
it, where it says since when it is signed in.

#### Scenario: Finding the line
- **WHEN** two browsers are signed in and the user looks at the page of one
- **THEN** the id on the page is the beginning of exactly one line of `mctl hub devices`
