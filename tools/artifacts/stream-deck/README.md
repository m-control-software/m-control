# stream-deck

> Generates an Elgato Stream Deck profile from declarative `*.deck.json` specs
> and installs it in place of the previous version. Windows only.

The spec is the source of truth; the profile on disk is a build output. A
captured profile encodes one machine (absolute paths, device model, UUID-named
folders), so it is regenerated rather than versioned. Rationale:
ADR-0010, "Generated artifacts" and "Corrections from the Stream Deck build".

## Usage

```bash
mctl run stream-deck check=true   # validate, resolve, build into a temp dir; write nothing
mctl run stream-deck              # build and install (close the Stream Deck app first)
```

Options are `key=value` input, not flags: `--check` is swallowed by mctl and
would install for real. `check` accepts `true/false`, `1/0`, `yes/no`, `on/off`.

The result reports the profile GUID, packs and pages, key count, the `script`
key launchers, and anything that couldn't be resolved on this machine
(`missingApps`, `missingProfiles`); after an install also the target path, the
backup location and any stale launchers removed (`removedLaunchers`).

### Did the output change?

Both modes also report content hashes (SHA-256) of the build:

- `pageHashes`: one per page, keyed by the page id from the spec. Covers the
  page's manifest and its rendered icons.
- `buildHash`: the whole build. Covers every page, the bundle manifest and the
  content of the `script` key launchers. It does not cover the scripts
  themselves, only which script a key runs and how.

The same specs give the same hashes, so keep the ones from an earlier run and
compare. A different page hash says which page to look at; a different
`buildHash` with equal page hashes means the bundle manifest (for example the
device) or a launcher changed. A new profile name changes every page hash,
because the id of every key is derived from it.

- **Compare on one machine only.** A build holds absolute paths, the device
  serial and icons drawn with the local fonts, so two machines may differ
  without anything being wrong. For the same reason an app that moved, for
  example into a new version folder, changes the hashes.
- **Compare builds with builds**, never with the installed profile: the Stream
  Deck app rewrites that by itself.

## Config (`tools.stream-deck` in `~/.m-control/config.json`)

| Key | Required | Meaning |
|-----|----------|---------|
| `profileName` | yes | Name of the generated profile; overrides the spec's `profile` |
| `packDirs` | yes | Directories holding personal or client packs (array, or one `;`-separated string; `%VAR%` expanded) |
| `profilesRoot` | no | Stream Deck profiles folder. Default `%APPDATA%\Elgato\StreamDeck\ProfilesV3` |
| `deviceModel` | no | Which device to bind to when several are known. The device of the profile itself always comes first; without a match the tool takes the first by profile name |
| `backupDir` | no | Where the previous profile is copied before replacement. Default `%TEMP%` |
| `launchersDir` | no | Where the `.vbs` launchers for `script` keys are written on install (tool-owned; stale ones are deleted). Default `%LOCALAPPDATA%\m-control\stream-deck\launchers` |

The manifest declares `timeoutMs: 120000`: a full generate-plus-install of a
93-key profile measured ~21 s, too close to the 30 s default.

## Packs and specs

A pack is a directory with one `*.deck.json` plus the icons and scripts it
references. Specs are found in this tool's own `specs/` (the shared pack, see
`specs/shared.deck.json`) and in every `packDirs` entry (the directory itself
or its `specs/` subfolder). Top-level spec fields: `specVersion`, `pack`,
`profile`, `accent`, `palette`, `apps`, `plugins`, `requires`, `pages`.

Merge rules (`lib/Spec.ps1`):
- An absent pack is a no-op: its pages, and the folder key that would open
  them, are not generated.
- Page ids are global; two packs claiming the same folder slot on the same
  parent page is an error, never a silent overwrite.
- Other profiles are referenced by **name** and never regenerated. If two
  installed profiles share a name the tool warns, because references to them
  become ambiguous.

The full format — every field, action type and icon form — is
[docs/spec-format.md](docs/spec-format.md). Personal and client packs stay
outside this repo. To migrate a hand-built setup, use
[docs/import-existing-setup.md](docs/import-existing-setup.md). With Claude
Code, the `author-deck-profile` skill drives both.

### Store apps

A Store app is declared with an `appx` block, like `snip` in the shared pack:

```json
"snip": {
  "appx": {
    "package": "Microsoft.ScreenSketch",
    "exe": "SnippingTool\\SnippingTool.exe",
    "aumid": "Microsoft.ScreenSketch_8wekyb3d8bbwe!App",
    "alias": "SnippingTool.exe"
  }
}
```

`alias` is optional. With it, the key stores the app's execution alias in
`%LOCALAPPDATA%\Microsoft\WindowsApps`, a path that stays the same after a Store
update.

**"the execution alias … is not available"** in a warning means that the app is
installed but Windows has no such alias, usually because it was switched off.
The key works now, but it stores the versioned package folder and can break
after a Store update. Switch the alias on in the Windows settings (search for
"App execution aliases") and run the tool again; or run the tool again after
each update.

**"the Store package could not be looked up"** means that `Get-AppxPackage`
failed, not that the app is missing. The tool still tries the app's
`candidates` and `command`, but such a key has no bundle id and may not launch
the app. The usual cause is `runtimes.powershell` set to PowerShell 7, where the
cmdlet may not work; the default, Windows PowerShell 5.1, has it.

## Safety

- Refuses to install while the Stream Deck app runs: the app rewrites
  profiles on exit and would discard the new one.
- Builds into a temporary staging directory; `check=true` stops there.
- Before replacing a profile, copies it to `backupDir`, then swaps by rename.
  A failed swap restores the previous bundle. A run killed mid-swap is
  recovered on the next install.
- The profile GUID is derived deterministically (UUIDv5) from the profile
  name, so re-running replaces the same profile instead of adding a new one.

## Runtime and dependencies

- Runtime `powershell`: Windows PowerShell 5.1 on Windows. Code must stay
  5.1-compatible (no ternaries, no `??`).
- The Stream Deck app, installed and started at least once. Plugins that
  keys use (listed under `requires.plugins`) must be installed.
- `System.Drawing` for icon rendering.

## Tests

The tests use temporary folders, never the live profiles. Which ones run
depends on the machine:

- Wherever PowerShell is installed (`pwsh` off Windows):
  `test/build-hash.test.ts`, and the alias and package lookup tests in
  `test/app-resolver.test.ts`.
- On Windows only, so also in the Windows CI job: everything else, such as the
  whole tool, the install and the `script` launchers. Off Windows, a change to
  those is not tested before that job.
