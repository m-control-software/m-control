# Proposal

## Why

`mctl` skips a tool whose `manifest.json` starts with a byte order mark, and says that the JSON is not
valid. Windows PowerShell 5.1 writes such a file with `Set-Content -Encoding UTF8`, and the mark is
invisible in an editor, so the message sends the author looking for a fault that is not there. The config
file is already accepted with a mark.

## What Changes

- `mctl` reads a manifest that starts with a UTF-8 byte order mark like the same manifest without one:
  `list`, `run` and `doctor` alike.
- A tool made from the Python template reads its own manifest with a mark too. Otherwise `mctl` would
  start it and it would crash on the same file. The Node.js template already does.

Not part of this change: other encodings such as UTF-16, the manifests of the browser extension and of
Logi Options+, and `pnpm new:tool`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `tool-manifest`: a byte order mark at the start of a manifest is allowed.

## Impact

- `packages/core`: loading of a manifest. No type, export or manifest version changes.
- `templates/python-tool`: tools made from now on. Tools that exist are not changed.
- Additive: every manifest that was accepted before is read as before.
