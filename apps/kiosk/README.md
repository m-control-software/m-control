# A window that covers one screen

It covers a screen that you name, such as a small touch screen below your monitor, and shows the dashboard. You can touch it while you type somewhere else: the
letters go on arriving where you type. Windows only.

**So far it runs from a checkout.** The installer does not know it yet, and nothing starts it at logon.

## Try it

It needs Windows 10 or 11 with .NET Framework 4.8 and the WebView2 Runtime, which are parts of Windows 11. No administrator rights. In a checkout
that is built (`pnpm install --frozen-lockfile`, `pnpm build`):

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1
```

1. It asks before it downloads the WebView2 SDK of Microsoft, 9 MB. Its hash is checked.
2. It compiles the window on your computer, with the compiler of Windows. Nobody has signed it, so an antivirus may say something.
3. It lists your screens, and takes the one of `-Screen`. Without `-Screen` it looks for a Xeneon Edge. When the screen is not there it stops
   here, and nothing is shown or started.
4. It starts the hub of the checkout when none runs, with your real sessions, and shows the window.

To end the window and to remove everything that was made:

```powershell
powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts\kiosk-try.ps1 -Remove
```

Everything is in `%LOCALAPPDATA%\m-control-window-checkout`. The window is one browser more in `mctl hub devices`, and `-Remove` signs it out.

## Which screen

`-Screen` takes the id of a model or the name of a screen, as the list of the script shows them: `-Screen DEL5678` or
`-Screen '\\.\DISPLAY2'`. Any size from 640 × 240 will do, and it need not be a touch screen. The id is better: the name changes with the cable. Your primary screen is covered only when you name it, and then
the window lies over everything there.

**For a place on a normal monitor,** such as a zone of FancyZones, or to open the board now and then, this window is the wrong one: it has no title
bar, is in no taskbar and lies on top. Install the page as an app of Edge or Chrome there (`mctl hub open`, then the button in the address bar).

## What it does by itself

- It is on its screen or nowhere. When the screen is unplugged it is gone, and some seconds after the screen is back so is the window. The same
  after sleep, after Win+L and after another resolution.
- When no hub runs it says so, and how to start one. When the hub comes back it loads the page again, so after an update you see the new one.
- It shows the page of the hub and nothing else: no links to elsewhere, no menus, no keys of a browser.

## When something is wrong

`window.log` in that folder says which screen it has taken or why none, whether the dashboard came, and whether the window ever had the
keyboard, with the name of the program that had it before. It has no path, no title and no name, so you can paste it. This shows the
screens, and no window:

```powershell
& "$env:LOCALAPPDATA\m-control-window-checkout\m-control-window.exe" --check | Out-Host
```
