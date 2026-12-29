# Design

## Context

[proposal.md](proposal.md) says why, and `specs/` what is true afterwards. What the owner decided before is in B-114
and is not repeated as a choice here: the hub listens on `127.0.0.1` only, a device is on this machine or elsewhere, no
scope includes another one, the CLI gets no `approve`, titles and branches need `content`, and one middleware stands
before all routes.

Much of this was tried outside of the repository, on Linux: see [What was tried](#what-was-tried). **What is said about
Windows was reasoning when this was written.** [What only Windows can show](#what-only-windows-can-show) lists it.

A rule for everything below, as in B-113: **what no item up to B-115 needs is not built here.** This is a tool for one
user on one machine today. The seams are for the devices of Phase 7; the walls are not built yet.

## Goals / Non-Goals

**Goals:** every line of "Done when"; one way for a credential to travel, which the dashboard, the CLI, the hooks and a
later device can all use; files that an older and a newer hub can share; a decision about settings that B-111 and B-115
can build without asking again.

**Non-Goals:** protection against a process of the same user (see decision 1); pairing, expiry, keys that cannot be
copied and a confirmation for risky actions (B-703, B-704); a list of devices for people; any setting.

## Decisions

### 1. What this protects against, and what not

Everything below was chosen against this table. A protection that stops nobody in it is not built.

| Who | What stops them | What does not |
|-----|-----------------|---------------|
| **A web page in the same browser,** from another site | It has no credential: that is kept per origin, and a page cannot read the storage of another origin. It cannot send `Authorization` without asking the hub first, and the hub allows no other origin. Its plain requests carry `Origin` or `Sec-Fetch-Site`, and are refused before a route sees them. A JSON body as `text/plain` is refused since B-104 | It can find out that something listens on the port. Nothing can hide that |
| **A page of another program on this machine,** such as a dev server on another port | The same. For a browser it is the same *site* but another *origin*, so the rule has to be "same origin" | With a cookie this would be the weak spot: see decision 2 |
| **DNS rebinding:** a name of the attacker that leads to `127.0.0.1` | `Host`. It is the only thing that tells: Chrome sends neither `Origin` nor `Sec-Fetch-Site` on such a request (tried). The page also has the storage of its own name, without the credential | — |
| **Another user of the machine** | Without a credential they get the health and nothing else. They cannot use the local channel, so they get no credential and no code (B-104) | **They can take the port while the hub is down.** Their page then has the origin of the hub, and the browser hands it what it kept for that origin. The hub does not start then and says that the port is taken. Loopback has no way to prove who listens. On a machine with users that the owner does not trust, the dashboard should not be used; the note goes into the README |
| **An agent with a shell,** or any process of the same user | **Nothing.** It can ask the channel for a code as `mctl` does, read the storage of the browser, write `devices.json`, or end the hub and run another. What is done: `mctl` has no command that approves, and the credential that `mctl` gets has neither `approve` nor `control`. So an agent cannot approve its own request by using `mctl` as it is meant to be used. It has to go around it on purpose, and from B-115 on the audit names the device that did it | Everything else |
| **Another device,** later | It cannot reach `127.0.0.1`. A credential carries `place`, set by the hub, and a `local-only` session goes only to `this-machine` (B-115) | Remote access is Phase 7, with its own threat model (B-702) |
| **Script injected into the dashboard itself** (a title that is shown as HTML) | Nothing here: it is the dashboard then, and can do what the dashboard can. B-105 escapes what it shows and sets a content policy | A credential that JavaScript can read can be read by that script too. Outside of this origin it is refused by the gate in a browser, and useless on another machine |

**Honest summary.** The credential is the lock. It keeps out another user of the machine who only knocks, and every web
page. `Host` keeps out rebinding. The checks of `Origin` and `Sec-Fetch-Site` are a second lock: with a credential in a
header no page gets through the first one, so they matter for the public routes and on the day somebody adds a route or
a way in that forgets the first lock. They cost fifteen lines, the item asks for them, and ROADMAP §2.7 names them.

### 2. How a credential travels: `Authorization: Bearer`, and no cookie

This is the decision that is hardest to change: every client is written against it, and an agent keeps the header of an
HTTP hook in its own settings (B-202).

| | **A header, `Authorization: Bearer` (chosen)** | A cookie (`HttpOnly`, `SameSite=Strict`) | Both |
|---|---|---|---|
| The browser sends it | Only when the page says so | By itself, with every request to the host | |
| Who else gets it | Nobody | **Every program on `127.0.0.1`, whatever its port:** a cookie belongs to a host, not to a port. Tried: the cookie of one port went to a server on another one, also with `SameSite=Strict`, `Secure` and the `__Host-` prefix | |
| A page on another port can use it | No | **Yes, unless the `Origin` check holds.** Tried: `fetch`, an image, an `EventSource` and a WebSocket from a page on another port all carried the cookie. The second lock becomes the only one | |
| Installed and development hub | Two origins, two storages | One cookie jar: names with the port in them, and each hub gets the cookie of the other | |
| The dev server of the dashboard | A proxy is safe (decision 8) | **A proxy becomes a way around the gate:** the browser sends the cookie to the dev server too, and the proxy passes it on with the `Origin` rewritten | |
| WebSocket and `EventSource` | Cannot set a header: see below | Sent by itself | |
| Script in the page can read it | Yes | No. It can still use it | |
| Other clients (CLI, hooks, a plugin) | The same way | A second way for them anyway | Two ways to get right, forever |
| Phase 7 | Fits: a key that cannot be copied signs for short-lived credentials (B-703), sent the same way | Replaced | |

A cookie has one real advantage, that script cannot read it. Decision 1 says what that is worth here. A header of our
own (`X-M-Control-…`) was rejected: every tool, OpenAPI and the HTTP hooks of the agents know `Authorization`, and
programs that log requests know to hide it.

**A stream.** A browser cannot set a header on a WebSocket or an `EventSource`. B-115 has decided on a WebSocket. The
rule from here: **the credential is never in an address and never a cookie.** The advice for B-115 is the first message
of the client, which has to carry its cursor anyway: the hub checks `Host` and `Origin` when the connection is made
(Chrome sends `Origin` on every WebSocket and no `Sec-Fetch-Site`, tried), sends nothing before that message, and closes
after two seconds without one. An `EventSource` would need the credential in the address; `fetch` with a stream would
not, should anybody want one later.

**The same answer for every client:** `401` with `NOT_SIGNED_IN` when there is no valid credential, and a client then
gets a new one in its own way. So a credential can be given an end later without breaking anybody.

### 3. What a credential is

**A random text that only the hub understands:** 32 bytes from the system, written with letters, digits, `-` and `_`,
after the prefix `mctl_`. The prefix lets a person or a secret scanner recognize one. A client compares nothing and
reads nothing from it, as with a cursor. The hub keeps a SHA-256 digest of it and never the text.

| | **Random, and a list in the hub (chosen)** | Signed claims, no list | A key pair per device |
|---|---|---|---|
| Take one device away | Delete its entry | Needs a list after all, or a new key for everybody | Delete its entry |
| Whoever reads the file of the hub | Gets digests, which open nothing | Gets the key, and can make any credential | Gets public keys |
| A copy of the credential | Works until its entry goes | The same | Useless without the key. Needs a signature on every request |
| Code | A map | A format, clocks, a key file | Much: this is B-703 |

The form is not a contract, because clients do not read it. **The digest is one:** a credential that a browser or an
agent's settings keep has to work after an update and after a rollback, so SHA-256 of the whole text stays for
`formatVersion` 1 (decision 5).

**No end and no renewal.** On this machine a credential that ends by itself protects against nobody in decision 1, and
it would break "after a reboot the dashboard comes up with no manual step" (B-108). An entry goes when somebody removes
it. Phase 7 gives a device elsewhere short-lived ones.

### 4. How each client gets one

**The local channel is where trust begins.** Since B-104, only this account on this machine can send a command there
(a pipe on Windows, a socket file with mode 600 on Linux). So the hub can hand a credential to whoever asks there, and
set `place` to `this-machine` without believing an address. The channel gets two more commands. An older hub answers
`UNKNOWN_COMMAND` to them, as B-104 foresaw.

| Client | How it gets it | Where it is kept | Scopes | Built |
|--------|----------------|------------------|--------|-------|
| **CLI** | `mctl` asks the channel for it, each time it needs the API | Nowhere. The hub makes it anew at each start and keeps it in memory | `status`, `content` | Here |
| **Dashboard** in a browser, also the kiosk window | `mctl hub open` asks the channel for a one-time code and opens the page with it. The page trades it at `POST /api/sign-in` | The storage of that browser for the origin of the hub (`localStorage`) | `status`, `content`, `approve`, `control`, `admin` | The channel, the route and the list here. The page and the command in B-105 |
| **Hooks** | `mctl hub hooks install` asks the channel for one that stays | Where B-202 puts it: a file for the shim, or the settings of the agent for an HTTP hook | `ingest` | B-202 |
| A plugin or another app on this machine | As the hooks, with the scopes it needs | Its own | Decided with it | With it (B-601) |

**The CLI: asked for, not stored.**

| | **Over the channel (chosen)** | A file with mode 600, written by the hub at its start |
|---|---|---|
| On disk | Nothing | A credential in plain text |
| Damaged, lost, old after a rollback | Cannot be | Possible, and needs a message each |
| Who can get it | Whoever may write to the channel | Whoever may read the file. On Linux the same people. On Windows the file has the rights of its folder, which `M_CONTROL_STATE_DIR` can put anywhere |
| Cost | One more local connection per command. Not measured | None |

This is between `mctl` and the hub of the same version, so it can change later without breaking anybody.

**Why the CLI gets `content`.** `mctl agents` (B-213) has to show what the dashboard shows, and without the hub it
scans by itself and shows titles and branches anyway. Without `content` it would show less with the hub running than
without. `sensitivity` is about what leaves the machine, and the CLI is on it.

**Why the CLI gets no `control`.** For the reason it gets no `approve`: an agent that may start or steer a session
through `mctl` can start one that asks nobody, and that is approving its own request with one more step. No command of
`mctl` in the roadmap needs it. A command that does (B-405 for todos, perhaps) decides again, in its own proposal.

**The dashboard gets all five** and no `ingest`. It is the place where the owner approves, steers and changes settings.
A device keeps the scopes it was given, so a dashboard that got fewer now would have to sign in again with each item
that brings a route.

**The first sign-in of a browser.**

| | **A one-time code from `mctl hub open` (chosen)** | The page shows a short code, and the user confirms it with `mctl` | The page is trusted because it comes from this machine |
|---|---|---|---|
| What the user does | One command, once per browser | Reads a code and types a command | Nothing |
| Public routes | One | Two, and one of them is asked again and again | None |
| A secret in an address | A code that works once, for 60 seconds, after `#` | None | None |
| Another user of the machine | Gets nothing | Can ask for confirmations; the user has to compare the code | **Gets the dashboard.** ROADMAP §2.7 forbids exactly this |
| The kiosk at logon (B-108) | Its launcher runs the same command | Somebody has to confirm once by hand | |

The code is 32 random bytes, kept in memory, works once, and dies after 60 seconds or with the hub. At most eight are
open; a ninth replaces the oldest. A wrong or old code gets `NOT_SIGNED_IN`. Nothing counts tries: a code cannot be
guessed.

**How the code reaches the page** is B-105, with these findings:

- After `#`, never after `?`: the browser sends that part to nobody, and it is in no `Referer` (tried).
- **Chrome keeps the address with the code in its history,** also when the page takes it out of the address bar with
  `history.replaceState` (tried). That is why it is a code that is spent by then, and never the credential.
- An address on a command line can be read by other users on Linux. `mctl hub open` can write a small file with mode
  600 that leads to the page, and open that: tried, the page gets the code, and the command line has only the path.
- A page that is reached from a file or from a link elsewhere arrives with `Sec-Fetch-Site: cross-site` (tried). So
  the files of the page cannot be behind the rule for the API (decision 6).
- The page of a dev server has its own origin and its own storage, so it signs in by itself: the command needs a way to
  name that address, or to print the code.

`POST /api/sign-in` is not an action in the sense of B-113: its body is `{ code }` without an idempotency key, because
there is no device yet that a key could belong to. A lost answer costs one more `mctl hub open`.

### 5. `devices.json`: what the hub remembers

```
<state folder>/devices.json
{ "formatVersion": 1,
  "hubId": "<uuid>",
  "devices": [ { "id": "<uuid>", "client": "cli" | "browser" | …, "place": "this-machine",
                 "scopes": ["status", "content"], "digest": "<sha-256, hex>" | null, "createdAt": "<time>" } ] }
```

- **`hubId` is born here.** B-113 said "with its first store", and this is the first one. `Device` carries it. B-115
  may move it into its own store and reads it here once.
- **The CLI is an entry without a digest,** so that its `id` stays the same in the audit of B-115. Its credential lives
  in memory.
- `client` says what kind of client it is. It is not in the contract yet: no route shows a list.
- **The hub is the only writer.** It reads the file at its start, keeps the list in memory, and writes the whole file
  after a change: to a new file next to it, then a rename, tried again a few times when Windows holds the old one. Mode
  600 on Linux; on Windows the rights of the folder. It holds no secret, but whoever can write it can add a device.

| | **A file of its own (chosen)** | In the store of B-115 (`node:sqlite`) | In `config.json` |
|---|---|---|---|
| Exists when this is built | Yes | No: B-115 comes after | Yes |
| After a rollback | Rules below, decided here | Whatever B-115 decides for the whole store. A migration that fails would also sign every screen out | |
| A person can look at it | Yes | With a tool | Yes |
| Who writes | The hub | The hub | The owner, the installer, and then the hub too: a file with tokens that three parties rewrite |

**An older and a newer hub share it** (ADR-0016: after a rollback, and with B-116 after every update):

1. `formatVersion` 1 is only ever extended. A new field is optional for a reader.
2. **A hub keeps what it does not know when it writes:** a field, a `client`, a scope. A scope that it does not know
   allows nothing, and stays in the file.
3. `digest` stays SHA-256 of the whole credential. A credential that a browser keeps works with every version.
4. A change that breaks one of these needs another file name, so that neither version reads the wrong thing, and says
   in its proposal what a rollback does.

**A file with the wrong content** (cut off, not JSON, another `formatVersion`, a device without a place): the hub moves it
to `devices.unreadable.json`, replacing an earlier one, starts with a new list, writes one line to its log, and
`mctl hub status` says so until the next start. Every browser then signs in again, and the hooks are installed again. A
hub that refuses to start was rejected: a file that only costs a sign-in must not take the status board away.

**The installed hub and the one of a checkout** have two state folders, so two files, two `hubId`s and two sets of
credentials. A browser keeps them apart by itself, because the two ports are two origins. A credential of one is
unknown to the other.

**What `mctl` offers, and when.** Nothing here: after this change the list holds the CLI alone. With the first client
that stays (B-105 or B-202): list the devices, and remove one, both over the channel. Removing is how a credential is
taken back when it was copied or lost; B-115 closes the stream of a removed device.

| The life of a credential | CLI | Browser | Hook |
|---|---|---|---|
| Made | At each start of the hub | When a code is traded | By `mctl hub hooks install` |
| Ends | With that hub | When its entry is removed, or the file was unreadable | The same |
| Lost | Asked for again | `mctl hub open`. The old entry stays until it is removed | Installed again |
| Copied | Works until the hub stops | Works on this machine until its entry is removed. Nothing notices it | The same, with `ingest` only |
| Update, rollback | A new one, by itself | Stays | Stays |

### 6. The gate

One function decides, for every request that the hub answers, before any route. It is the first code in
`apps/hub/src/domain/`: it gets the facts of a request and of the device, and needs no Node built-in.

| # | Check | Refused with |
|---|-------|--------------|
| 1 | **`Host`** is there once and is exactly `127.0.0.1:<the port the hub listens on>`. The target of the request is a path, or names the same address | `NOT_ALLOWED` (403). Without any `Host`, Node answers 400 as today |
| 2 | **`Origin`**, when it is there, is there once and is exactly `http://127.0.0.1:<port>`. **`Sec-Fetch-Site`**, when it is there, is `same-origin` or `none` | `NOT_ALLOWED` |
| 3 | The route is public → it is answered | |
| 4 | **`Authorization`** is there once, as `Bearer` and a credential that the hub knows | `NOT_SIGNED_IN` (401), with `WWW-Authenticate: Bearer` |
| 5 | The route exists | `NOT_FOUND` (404) |
| 6 | The device has **the scope** of the route | `NOT_ALLOWED` |

- **1 before everything,** because it is the only check that a rebinding page cannot pass.
- **`Host` as it was sent.** Node keeps the first of two `Host` lines and the adapter of Hono builds the address from
  it, or from the target when that is a whole address (tried: that is what the verifier of B-104 found). The headers
  that Hono hands on have both lines, joined by a comma, so a comparison with the one right value refuses two lines, and
  the same holds for `Origin` and `Authorization`. A test over a real socket keeps it that way when the adapter changes.
- **`localhost` is refused** as a `Host`, as the spec already says for clients.
- **A request without `Origin` and `Sec-Fetch-Site`** is no browser, or an old one. It passes 2, and the credential
  decides. That is what `mctl`, a hook and `curl` send. Refusing it would lock every client out that is no browser.
- **`none`** is what a browser sends when the user typed the address or used a bookmark. A page cannot set either
  header: an attempt changed nothing (tried in Chrome).
- **Unknown without a credential is 401, not 404.** Somebody who is not signed in does not learn which routes exist. It
  also makes "the unknown ones too" one rule and not two.
- **No answer has an `Access-Control-…` header.** A preflight from a page is refused by 2 like any other request. There
  is no list of other origins, in no hub and behind no option.
- A message says what is expected, such as the address to use, and never what was sent.
- **Refused requests are not logged,** as since B-104: a page could fill the log. A sign-in that works is logged with
  the id of the new device.
- **The files of the dashboard are not behind 2 and 4:** a browser has to be able to load the page before it has a
  credential, and by a link. B-105 declares them, and should refuse being shown in a frame, or a page could put the
  dashboard under a fake button.
- **A WebSocket** is not a route of Hono. B-115 calls the same function when the connection is made.

### 7. A route declares its scope

- The type `Route` already refuses a route without one, and a test in the contracts lists every route with its scope.
- **New: the hub checks it when it starts.** A route whose scope is not one of the six and not the word `public` keeps
  it from starting, with a message that names the route. The same code runs in the trial of the installer (B-116), so
  such a version is never switched to. This catches what the compiler does not see: a cast, and a table of routes that
  was put together at run time.
- **The public routes are `health` and `signIn`,** and the test in the contracts names both, so a third one is a
  deliberate line in a diff.
- **Health stays as it is:** `status` and `contractVersion`, for everybody who passes 1 and 2. So a page of another
  origin does not get it, and the installer, `curl` and a monitor do. It says nothing about the machine, the version or
  whether somebody is signed in. With a credential it says the same.

### 8. The dev server of the dashboard

`ng serve` gives the page another port, so another origin. The hub does not learn about it. **The dev server passes
`/api` on to the hub of the checkout, and presents the address and the origin of that hub:**

```
proxy: { '/api': { target: 'http://127.0.0.1:29641', changeOrigin: true, ws: true,
                   headers: { origin: 'http://127.0.0.1:29641' } } }
```

Tried with Vite 8.4, which Angular's dev server is built on: `Host` and `Origin` arrive as the hub's own, also for a
WebSocket. That is no hole, because the credential is in a header: a foreign page that sends a request to the dev
server has no credential, and its `Sec-Fetch-Site: cross-site` is passed on and refused. Vite itself refused a foreign
`Host`. With a cookie the same proxy would be a way in (decision 2).

*Rejected:* a list of allowed origins in the hub of a checkout. It is code in the gate that the installed hub carries
too, behind a condition.

### 9. The trial of the installer (`--check`, B-116)

It opens no port, takes no lock, reads no setting and touches no file. So the API gets its list of devices handed in,
and the trial hands in an empty one that writes nothing. Its request for the health has to name an address, as every
request now. It tries what a version cannot do without: that every route has a scope, and that the gate answers.

### 10. Settings

Nothing is built here. These are the rules for B-111, B-115 and B-209.

**What a screen is: one browser that is signed in,** so one device. The kiosk window on the Xeneon has a profile of its
own, so it is a screen of its own. Two windows of one browser are one screen.

| | Where | Who writes | How it reaches others |
|---|---|---|---|
| **Shared:** alerts, which agents are read | The store of the hub, in its state folder (B-115) | The hub alone, on a request with `admin`. Reading needs `status` | A topic `settings` of the stream, with the whole new state, and in the snapshot |
| **Of one screen:** theme, brightness, font, motion | The storage of that browser (`localStorage`) | The page | Not at all. Windows of the same browser see it at once |
| **Of the machine:** paths, commands, credentials of tools | `~/.m-control/config.json`, as today | The owner and the installer. **The hub reads it and never writes it** | Read at the start |

- **Why a screen's own settings are not in the hub.** The page has to have its theme before the hub answers, and also
  while the hub is down, or it flashes in the wrong one. They are lost together with the sign-in, when the storage of
  the browser is cleared, so nothing is left behind in the hub. The cost: the brightness of the strip cannot be set from
  the desktop, and two windows of one browser cannot differ. Moving them into the hub later, by the id of the device,
  breaks nobody.
- **Why shared settings are not in `config.json`.** A change in the dashboard applies at once, so the hub would rewrite
  a file that holds tokens, that the owner edits by hand and that the installer changes. A project config on top makes
  no sense for a hub, which has no current directory. The installed hub and the one of a checkout would share alert
  limits. The rule of thumb: **what a control in the dashboard changes is a setting of the hub; what names a path, a
  command or a credential of this machine is config.** The open `tools.*` schema stays what it is, for tools.
- **Two at once.** A change names only the fields that it changes. The hub applies them in the order they arrive: the
  last one wins for each field, and every screen then gets the whole result. No version number and no "changed
  meanwhile" for a slider.
- **An older hub with newer settings** keeps a field that it does not know, and uses its own default for a value that
  it does not know, without writing it back. What a rollback does with the store as a whole is B-115's question.
- The port of the hub stays a variable of the environment (B-104).

| Item | Adds |
|------|------|
| B-105 | The theme switch, with the storage of the browser. The sign-in of the page, and `mctl hub open` |
| B-115 | The store, and the topic `settings` |
| B-111 | The shapes and the routes of the shared settings, and the page |
| B-209, B-210 | The settings of alerts themselves |

### 11. What is a contract from now on

| What | Why it is hard to change | Compared in |
|------|--------------------------|-------------|
| `Authorization: Bearer`, and nothing else | Every client, and settings of agents that keep the header | 2 |
| `401` means "get a new credential" | Every client relies on it | 2 |
| The digest in `devices.json`, and the rules for that file | Credentials that are kept elsewhere; older and newer hubs | 3, 5 |
| The six scopes | Since B-113. None is added or renamed here | — |
| `POST /api/sign-in` and its shapes | Little: a page of another version loads itself again (B-113) | 4 |
| The two commands of the channel | Little: `mctl` and the hub of one version use them. They stay anyway | 4 |

Not a contract: the form of a credential and of a code, the scopes that the CLI and the dashboard get, and where a
client keeps its credential.

### 12. Layout

```
packages/contracts/src/sign-in.ts          SignIn, SignedIn; the route in routes.ts
apps/hub/src/domain/gate.ts                decide(): the six checks, pure
apps/hub/src/app/devices.ts                the list in memory, codes, credentials; what the channel and the route call
apps/hub/src/app/refused.ts                how a use case says no with a code of the contract
apps/hub/src/adapters/secrets.ts           random values and the digest: `app/` may not use a Node built-in
apps/hub/src/adapters/devices-file.ts      reading and writing devices.json
apps/hub/src/adapters/api.ts               the gate before all routes; the check of the scopes at the start
apps/hub/src/adapters/channel.ts           the commands `credential` and `code`
packages/core/src/hub-channel.ts           the two questions for mctl, and one more field of the status
```

## The cut

This fits one pull request **because three things are left out**, each with the item that has a use for it: the page
side and `mctl hub open` (B-105), the list of devices for people (B-105 or B-202), and every setting. With them it
would be an L. What is built is one gate, one file and one route, each with its tests.

The price: nothing here can be tried by hand except with `curl`, and the route for the sign-in has no caller in the
repository until B-105. The other cut would be to move the route and `devices.json` to B-105 as well. That was
rejected: B-105 is an M about layout already, and the file format and the first public route that does something
belong into the item whose review is about them.

## What was tried

On Linux, Node 24.24, Hono 5.0.4 with `@hono/node-server` 2.1.13 from this repository, Chrome for Testing 159 without a
window, Vite 8.4.4. Small programs in a folder under `/tmp`, deleted again. No hub of m-control was started.

| Tried | Result |
|-------|--------|
| Two `Host` lines, and a whole address as the target, against the adapter | Both answered today. Node keeps the first line; the headers of the request have both, joined |
| A model of the gate of decision 6, 26 requests over a real socket | Refused: two `Host` lines in either order and the same one twice, a foreign target, `localhost`, no port, a foreign or `null` or double `Origin`, `Sec-Fetch-Site` `cross-site` and `same-site`, no or a wrong or a double credential, one as `Basic`, one in the query, a missing scope, a preflight. Unknown route: 401 without a credential, 404 with one |
| The same model, attacked by pages in Chrome that were handed the credential | From another port and from another site: no request reached a route, also with forged `Origin`, `Host` and `Sec-Fetch-Site`. Through a name that leads to the hub: 403 for the page and for a request with the credential |
| What Chrome sends, in 40 kinds of request | `Origin` is missing on a same-origin `GET` and on every image, frame and plain `fetch` from elsewhere; `Sec-Fetch-Site` tells those apart. A WebSocket has `Origin` and no `Sec-Fetch-Site`. To a name that is not this machine, Chrome sends no `Sec-Fetch-…` at all |
| Cookies of one port, on another port | Sent, with `SameSite=Strict`, with `Secure`, and with the `__Host-` prefix |
| The storage of a page, from another port and under another name | Empty in both |
| `401` with `WWW-Authenticate: Bearer`, by `fetch` and as a page | Status 401 both times; nothing waited for a sign-in window |
| A code after `#`, from a local file with mode 600, taken out by the page | The server never sees it, and no `Referer` has it. The history of the profile keeps the address with the code |
| The proxy of Vite, as it is and with `changeOrigin` and a set `Origin` | As in decision 8 |

**Only read, not tried:** that Firefox (from 90) and Safari (from 16.4) send `Sec-Fetch-Site`; that WebView2 behaves as
Chrome; that Angular's `proxy.conf` hands these options on to Vite; that a browser opens no sign-in window for the
scheme `Bearer` when it has a window. B-105 and B-108 meet all four.

## What only Windows can show

| What | How |
|------|-----|
| The two new commands of the channel, the gate and `devices.json` | The integration tests run there in CI |
| The rename of `devices.json` while a scanner or an editor holds it | A test with a reader, as for the log |
| **Not in CI:** another user of the machine cannot read or write `devices.json` in the default state folder, and gets no credential from the channel | By hand, with the steps in the handoff (O-15) |

## Documents

No new ADR. ADR-0015 lists these three questions under "Left open here", and `write-adr` says that such an answer
belongs into the ADR that asked. It gets a dated note, as for B-104: *"A credential travels in `Authorization: Bearer`,
never in a cookie or an address. Whoever may use the local channel gets one without having one: the CLI its own, with
`status` and `content`; a browser a one-time code that it trades. The hub keeps digests in `devices.json`. Shared
settings are in the store of the hub, a screen's own in its browser, and the hub never writes `config.json`."* If the
owner wants the reasons outside of an archived change, decisions 1 and 2 are what an ADR would hold.

## Risks / Trade-offs

- **The credential of a dashboard can be read by script in the page.** → Decision 1. B-105 keeps untrusted text out of
  HTML and sets a content policy; B-703 replaces it for devices elsewhere.
- **Another user who takes the port** gets what the browser kept. → Named in the README. Nothing on loopback prevents
  it.
- **On Windows, another user can also create the pipe of the channel first,** since B-104. Tried while this was built,
  see "What was found while building". → Not solved here. It has to be before `mctl hub open` (B-105).
- **A route with no caller.** → Tests through the real hub, and B-105 follows.
- **`devices.json` grows** with every browser whose storage was cleared. → A few hundred bytes each. The list for
  people removes them.

## What was found while building

- **The adapter answers some requests before the gate sees them:** a `Host` or a target that is no address, and an
  encoded way up in a path. They get 400 without a body, so the delta of `hub-api` says that too. Nothing of a route is
  reached.
- **A target with a user name in it** (`http://x@127.0.0.1:…/`) got past the comparison of the address, and then failed
  as a fault of the hub, which anybody could have used to fill its log. The gate refuses it.
- **The gate asks Hono which function it is about to run** (`matchedRoutes`), and each of those belongs to one route.
  It does not look the path up again: Hono decodes one, and two routes can fit one request. The first version compared
  the text of the path, and with two equal rows it checked the last and ran the first. Equal rows now keep the hub from
  starting, and rows that only overlap are checked as the one that runs.
- **When a device cannot be saved,** the browser gets `INTERNAL` and no credential, and the code can be used again.
- **Damaged and not to be opened are two things.** Only a file whose content was read and is wrong is moved away, and
  while it cannot be moved it is not written over. One that cannot be opened can be a good one, held by another
  program: it stays, and nobody signs in until the hub is started again. Picking it up while the hub runs was left out:
  the hub would change its `hubId` and its list under clients that are connected.
- **The pipe on Windows,** tried with two throwaway users on a runner of CI:
  - While the hub runs, another user can neither connect to its channel nor add an instance of the pipe, and cannot read
    or write the default state folder.
  - While no hub runs, another user can have the names first. With rights for everybody, `mctl hub status` and
    `mctl hub start` say that a hub runs, with the address that the other program gives, and exit with 0. The two new
    questions get what that program says. `mctl hub stop` ended a process of the victim that the program named, because
    it also had the name that proves a process.
  - A state folder outside of the home has the rights of the place where it is, so another user can change the list of
    devices there.
