# Spec Delta

## MODIFIED Requirements

### Requirement: The hub serves the page of the dashboard
The hub SHALL answer `GET` and `HEAD` for `/` with the page of the dashboard, and for the path of every file of that
page with that file, each with the content type of its kind: a script, a style, a font, an image as SVG, PNG or icon,
a text, and the manifest of the app as `application/manifest+json`. It SHALL answer nothing else outside of `/api`:
any other path there is treated as a route that does not exist. The page SHALL be the one of the version of the hub.

#### Scenario: The page
- **WHEN** a browser asks the hub for `/`
- **THEN** the answer is 200 with the page as HTML

#### Scenario: A file of the page
- **WHEN** the page asks for a script, a style, a font or an image that it names
- **THEN** the answer is 200 with that file and its content type

#### Scenario: The manifest and its icons
- **WHEN** a browser asks for the manifest that the page names, and for an icon that the manifest names
- **THEN** each answer is 200, the first as `application/manifest+json` and the second as `image/png`

#### Scenario: A path that is no file of the page
- **WHEN** a request without a credential asks for a path outside of `/api` that the page does not have
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, as for a route that does not exist

#### Scenario: Another method
- **WHEN** a request without a credential sends `POST` to `/`
- **THEN** the answer is 401 with `NOT_SIGNED_IN`
