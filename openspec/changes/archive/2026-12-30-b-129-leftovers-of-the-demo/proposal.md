# Proposal

## Why

The verifiers of B-106 (demo hub) and B-126 (list of devices) found gaps that were not urgent. Each is small. Together
they are messages that are not true, a demo that a command without `--demo` can still end or open, and a credential in
`devices.json` that works and that nobody can remove.

## What Changes

- **With `M_CONTROL_STATE_DIR` on the folder of a demo,** `mctl hub stop`, `status`, `open` and `devices` without `--demo`
  refuse it, as `start` does already, and say what to do instead. An install or a rollback leaves such a demo alone also when it hangs.
- **`mctl hub status --demo`** on a hub that is no demo names no command that would leave that hub alone. A demo that does
  not start is called "the demo hub" in the message.
- **Devices:** only the entry of the command line without a digest is refused. One that calls itself the command line and has a
  digest is a credential that works: it is listed as one that can be removed, and can be. Two entries with one id are
  removed with their whole id, both at once.
- **"Last here"** is noted also when a new day has begun since the last note, and when the last page closes. The day in the
  list is then true. It stays at one write an hour for a browser, and one more for a new day.
- **A removal that the hub refuses** is told with the reason that the hub gave.
- **The page of a demo** says "8 made-up sessions", and its installed app is called "m-control demo".
- The dev server of the page can ask the demo hub of the checkout: `--configuration=demo`.

**Not part of this change:** the icon of the app of a demo, the title of its tab, and a rollback to an `mctl` from before the
demo.

## What a user notices

1. The refusals and the messages above. No command that worked on the hub it was meant for works in another way.
2. "made-up" on the page of a demo, and the name of its app. An app that is installed already gets the new name when the
   browser next looks at the manifest, which the browser decides.
3. In `mctl hub devices`, nothing for a file that only the hub has written.

## Capabilities

### Modified Capabilities

- `cli`: which hub a command without `--demo` means, what `status --demo` says of a hub that is no demo, the list of the
  devices and a removal.
- `hub`: which entry cannot be removed, entries with one id, and when "last here" is noted.
- `hub-api`: the manifest of a demo hub.
- `dashboard`: how the page of a demo counts sessions, and the name of its app.

## Impact

- **Contracts:** no message in `packages/contracts` changes, and no field of the local channel or of `devices.json`.
- **Between versions:** an older hub goes on refusing an entry that calls itself the command line. An older `mctl` lists
  one as "command line" without "cannot be removed", and can remove it with a newer hub.
- **Security:** nothing gets a new right. The credential of the command line is in no file and cannot be removed. When the
  file has no entry for it, the hub adds one at its start, also when another entry only calls itself so.
- **Dependencies, store:** none.
