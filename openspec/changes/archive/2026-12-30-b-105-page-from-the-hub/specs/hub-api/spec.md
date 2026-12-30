## ADDED Requirements

### Requirement: The hub serves the page of the dashboard
The hub SHALL answer `GET` and `HEAD` for `/` with the page of the dashboard, and for the path of every file of that
page with that file, each with the content type of its kind. It SHALL answer nothing else outside of `/api`: any other
path there is treated as a route that does not exist. The page SHALL be the one of the version of the hub.

#### Scenario: The page
- **WHEN** a browser asks the hub for `/`
- **THEN** the answer is 200 with the page as HTML

#### Scenario: A file of the page
- **WHEN** the page asks for a script, a style, a font or an image that it names
- **THEN** the answer is 200 with that file and its content type

#### Scenario: A path that is no file of the page
- **WHEN** a request without a credential asks for a path outside of `/api` that the page does not have
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, as for a route that does not exist

#### Scenario: Another method
- **WHEN** a request without a credential sends `POST` to `/`
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

### Requirement: The page is reached by a link, and its files only by the page
The hub SHALL answer `/` without a credential, also for a request with `Sec-Fetch-Site` other than `same-origin` or
`none`, because a browser comes to it from a file or a link before it has a credential. The files of the page SHALL be
answered without a credential too, and SHALL be refused with `NOT_ALLOWED` for a request of another origin, as every
public route. Both SHALL be refused with `NOT_ALLOWED` for a request that does not name the hub by its own address.

#### Scenario: From a local file
- **WHEN** a browser is led to `/` by a file on this machine, and marks the request as `cross-site`
- **THEN** the answer is 200 with the page

#### Scenario: A script of the page, asked by another site
- **WHEN** a page of another origin asks for a file of the page
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A name that leads to this machine
- **WHEN** a browser asks for `/` under another name that leads to `127.0.0.1`
- **THEN** the answer is 403 with `NOT_ALLOWED`

### Requirement: The page cannot be framed and runs only what the hub serves
The answer for `/` SHALL carry a content policy that allows scripts, styles, images, fonts and connections of the
origin of the hub only, no inline script, no inline style and no evaluated text, and no page that shows it in a frame.
Every file of the page SHALL be marked so that a browser takes it only as its declared type, and so that a page of
another origin cannot load it.

#### Scenario: In a frame of another page
- **WHEN** a page of another origin shows the dashboard in a frame
- **THEN** the browser shows nothing of it

#### Scenario: The page as it is built
- **WHEN** a browser loads the page from the hub, signs in and opens the stream
- **THEN** the browser reports nothing that the policy refused

### Requirement: A browser never shows a page that is older than its hub
Every answer for the page and its files SHALL tell the browser to ask the hub again before it uses a copy that it
kept, and SHALL carry a mark of its content, so that the answer for an unchanged file has no body. The page SHALL
register no service worker.

#### Scenario: After an update
- **WHEN** a hub is replaced by one of another version, and a browser that has loaded the page before loads it again
- **THEN** it shows the page of the new version

#### Scenario: Nothing has changed
- **WHEN** a browser asks again for a file that it has, with the mark of its copy
- **THEN** the answer is 304 without a body

### Requirement: The page names the version of its hub
The page that the hub serves SHALL carry the version of that hub, in a place that the page can read before it is signed
in. The health SHALL NOT name the version, as before.

#### Scenario: A hub of a checkout
- **WHEN** a browser loads the page from the hub of a checkout
- **THEN** the version in the page ends with `-dev`

### Requirement: The page and its files are no routes of the contract
The page of the dashboard and its files SHALL NOT be routes: they have no scope and no shape, they are not in the
OpenAPI file, and a client is not written against them. What this specification says of a route, of its scope and of
the shape of its answer SHALL NOT apply to them. What it says of a request SHALL apply: the address of the hub, and for
the files the origin. A request for them that the hub refuses SHALL get an error of the contract, as any other.

#### Scenario: The list of public routes
- **WHEN** somebody lists the routes of the contract that need no scope, while the hub serves a page
- **THEN** the list is the health route and the sign-in route, as before

#### Scenario: A file of the page, refused
- **WHEN** a page of another origin asks for a file of the page
- **THEN** the answer is the error `NOT_ALLOWED` of the contract, as JSON

### Requirement: A hub without a page says so in place of the page
A hub that has no page SHALL answer `/` with the status 503 and a text for a person that says how to get a page. This
SHALL be the one answer of the hub that is neither a shape nor an error of the contract.

#### Scenario: No page
- **WHEN** a browser asks a hub without a page for `/`
- **THEN** the status is 503, and the text says how to get a page

## MODIFIED Requirements

### Requirement: A page of another origin gets nothing
The hub SHALL refuse with `NOT_ALLOWED` a request whose `Origin` header is not exactly `http://127.0.0.1:<port>` or is
there more than once, or whose `Sec-Fetch-Site` header is neither `same-origin` nor `none`. This SHALL hold for every
route, the public ones too, and for a page on another port of this machine; the one exception is the page of the
dashboard at `/`. A request with neither header SHALL NOT be refused for that. No answer SHALL allow another origin.

#### Scenario: A website reads the health
- **WHEN** a page of another site asks for `GET /api/health`, with or without `Origin`
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A page on another port
- **WHEN** a page that another program serves on `127.0.0.1` sends a request to the hub
- **THEN** the answer is 403 with `NOT_ALLOWED`

#### Scenario: A page asks first
- **WHEN** a page of another origin sends the request with which a browser asks whether it may send a header
- **THEN** the answer is 403, and no header of it allows anything

#### Scenario: A program that is no browser
- **WHEN** a request for the health has neither `Origin` nor `Sec-Fetch-Site`
- **THEN** it is answered

#### Scenario: The page from a link
- **WHEN** a browser follows a link on another site to `/` of the hub
- **THEN** the page is answered, and it has no credential until the user signs that browser in

### Requirement: Without a valid credential only the public routes answer
A request without a credential that the hub knows SHALL be answered with `NOT_SIGNED_IN`, unless its route is public or
it asks for the page of the dashboard or one of its files. This SHALL hold for a path that no route and no file of the
page has too, so that only a signed-in device learns which routes exist. The answer SHALL name the scheme `Bearer` in
`WWW-Authenticate`. A client that gets `NOT_SIGNED_IN` SHALL get a new credential in the way it got the first one.

#### Scenario: No credential
- **WHEN** a request for a route with a scope has no `Authorization` header
- **THEN** the answer is 401 with `NOT_SIGNED_IN`, and nothing is done

#### Scenario: A credential that the hub does not know
- **WHEN** a request carries a credential that was never issued, or whose device was removed
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: An unknown route, not signed in
- **WHEN** a request without a credential asks for a path that no route has
- **THEN** the answer is 401 with `NOT_SIGNED_IN`

#### Scenario: The page, not signed in
- **WHEN** a browser without a credential asks for `/`
- **THEN** the page is answered

### Requirement: The hub sends only what the contract has
Every answer of a route SHALL be valid for the shape that the route declares, without any other field. When the hub
cannot make such an answer, it SHALL send the error `INTERNAL`. The page of the dashboard and its files are no routes:
they are sent as they were built.

#### Scenario: A field too many
- **WHEN** the hub has more data for an answer than the shape has fields
- **THEN** the client does not get the other fields
