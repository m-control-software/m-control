# The hub at logon, and a window that covers one screen

`m-control-window.exe` is a small program for Windows that does two things:

- **It looks after the hub.** It starts it, and starts it again after a crash, three times at most. When you stop the hub with `mctl hub stop`, it stays stopped.
- **It covers a screen that you name with the dashboard**, such as a small touch screen below your monitor. You can touch it while you type somewhere
  else: the letters go on arriving where you type. You can do without the window.

It needs Windows 10 or 11 with .NET Framework 4.8 and, for the window, the WebView2 Runtime. Both are parts of Windows 11. No administrator rights.

## Get it

The installer (`scripts\install.ps1`) compiles it on your computer with the compiler of Windows, after each update too. Nobody has signed it, so an
antivirus may say something. For the window it needs the WebView2 SDK of Microsoft, 9 MB, and asks you once. Changed your mind? Run it again with `-Window yes`.
When something is missing, m-control is installed all the same, and a line says what to do.

```powershell
mctl autostart on        # from the next logon on
mctl autostart status    # is it on, and which screen does the window take?
mctl autostart off
```

To start it now, without a logon, and to end it:

```powershell
& "$env:USERPROFILE\.m-control\window\m-control-window.exe"
& "$env:USERPROFILE\.m-control\window\m-control-window.exe" --stop | Out-Host
```

Its end is not the end of the hub.

## Which screen

Name it in `~/.m-control/config.json`, next to what is there, by the id of its model:

```json
"window": { "screen": "DEL5678" }
```

- This lists your screens with their ids, and shows nothing: `& "$env:USERPROFILE\.m-control\window\m-control-window.exe" --check | Out-Host`
- Without a name it looks for a Xeneon Edge. `"none"` means no window on any screen.
- After a change, start the program once more. The one that runs then reads the config again.
- Any size from 640 × 240 will do, and it need not be a touch screen.
- **Your primary screen is never covered,** also when the named one becomes it because you have unplugged the others: the window would lie over everything there.
- The name of a screen, such as `\\.\DISPLAY2`, changes with the cable, so the config does not take it. For one time, `--screen=` of the program does, and then
  also for the primary screen.

**For a place on a normal monitor,** such as a zone of FancyZones, or to open the board now and then, this window is the wrong one: it has no title
bar, is in no taskbar and lies on top. Install the page as an app of Edge or Chrome there (`mctl hub open`, then the button in the address bar).

## Close the window on its screen

Hold a finger or the mouse in the corner at the top on the right for two seconds, and tap "Close". The hub goes on. The window is back at the next logon,
or when you start the program again.

## What it does by itself

- It is on its screen or nowhere. When the screen is unplugged it is gone, and some seconds after the screen is back so is the window. The same
  after sleep, after Win+L and after another resolution.
- When no hub runs it says so, and how to start one. When the hub comes back it loads the page again, so after an update you see the new one.
- It shows the page of the hub and nothing else: no links to elsewhere, no menus, no keys of a browser. It never starts or shows a demo.
- It is one browser more in `mctl hub devices`.

## When something is wrong

`~/.m-control/window/window.log` says what happened with the hub, which screen the window has taken or why none, whether the dashboard came, and whether
the window ever had the keyboard, with the name of the program that had it before. It has no path, no title and no name, so you can paste it.

After `mctl rollback` to a version from before the autostart, the program stays and starts the hub of that version. Two things are different then:

- That `mctl` has no `autostart`: switch it off in the Task Manager (Startup apps), or go forward again first.
- When its `mctl hub stop` has to end a hub by force, it does not write down that you wanted it. The program takes that for a crash and starts the hub again, three times at
  most. A clean stop, which is the usual one, stays a stop. To be sure, end the program first, with `--stop`.

## From a checkout

`scripts\kiosk-try.ps1` makes one of its own for the hub of a checkout, which only shows the window and starts nothing at logon:

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1 -Screen DEL5678
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1 -Remove
```

Everything of it is in `%LOCALAPPDATA%\m-control-window-checkout`, and `-Remove` takes it away and signs it out.
