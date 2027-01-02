import { type Env, powerShell } from './powershell';

// The two scripts that show a window and open a folder on Windows. Each runs once for one request, in a
// PowerShell of its own, and says one line: an outcome and a program, as words from the lists of window.ts.
// What they are given is on their input, never on their command line, which every program of the user can
// read. They are on the command line as they are here, so that everybody can read what runs, and have no
// double quotes, which would need escaping there.

/**
 * Brings the window `$h` to the front, and says what came of it. WindowPattern is the interface of Windows for a
 * program that operates another one. Windows lets only the program that got the last input do this, so the code
 * of Microsoft behind SetWindowVisualState sends one reserved key, 0xB9, that no program uses. It runs in this very
 * PowerShell, so that is the process that sends it. Take that one call out, and the window stays behind and this says so.
 *
 * The window is asked for the state that it has: `Normal` would make a large one small. Then the focus is looked
 * for from its element up, because the focus of a console is in another process than its window.
 */
const COME = [
  'function Come($h) {',
  '$A = [Windows.Automation.AutomationElement];',
  '$p = $A::FromHandle([IntPtr]$h).GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern);',
  '$s = $p.Current.WindowVisualState;',
  "if ($s -eq 'Minimized') { $s = 'Normal' };",
  // Refused, as for a window of an administrator: then it is behind, and that is what this says.
  'try { $p.SetWindowVisualState($s) } catch { };',
  'Start-Sleep -Milliseconds 200;',
  'try { $f = $A::FocusedElement } catch { $f = $null };',
  "if ($null -eq $f) { return 'asked' };",
  'try { for ($i = 0; $i -lt 99 -and $null -ne $f; $i++) {',
  "if ($f.Current.NativeWindowHandle -eq $h) { return 'shown' };",
  '$f = [Windows.Automation.TreeWalker]::RawViewWalker.GetParent($f) };',
  // The element with the focus can be gone meanwhile.
  "return 'behind' } catch { return 'asked' } };",
].join(' ');

/** Whatever goes wrong is one word. An error of PowerShell can have a path in it, and goes nowhere. */
const script = (...lines: string[]): string =>
  [
    "$ErrorActionPreference = 'Stop';",
    "$word = 'failed'; $program = '-';",
    'try {',
    'Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes;',
    COME,
    ...lines,
    "} catch { $word = 'failed' };",
    "[Console]::Out.WriteLine($word + ' ' + $program)",
  ].join(' ');

/** It gets the PID of the session and its start time. */
export const SHOW_WINDOW = script(
  "$id, $start = [Console]::In.ReadLine().Split(' ');",
  '$p = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue;',
  "if ($null -eq $p -or $p.StartTime.ToFileTimeUtc().ToString() -ne $start) { $word = 'ended' } else {",
  "$word = 'not-found'; $h = 0; $born = $null;",
  'for ($n = 0; $n -lt 8; $n++) {',
  "$c = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $id);",
  // A parent is older than its child. A younger one has got the id of a parent that has ended.
  'if ($null -eq $c -or $null -eq $c.CreationDate -or ($null -ne $born -and $c.CreationDate -gt $born)) { break };',
  // The window of Explorer is no place where a session runs.
  "if ($c.Name -eq 'explorer.exe') { break };",
  '$born = $c.CreationDate;',
  '$p = Get-Process -Id $id -ErrorAction SilentlyContinue;',
  'if ($null -ne $p) { $h = [int]$p.MainWindowHandle };',
  'if ($h -ne 0) { break };',
  '$id = $c.ParentProcessId };',
  'if ($h -ne 0) {',
  '$kind = [Windows.Automation.AutomationElement]::FromHandle([IntPtr]$h).Current.ClassName;',
  "$program = if ($kind -eq 'ConsoleWindowClass') { 'console' }",
  "elseif ($c.Name -eq 'WindowsTerminal.exe') { 'windows-terminal' }",
  "elseif ($c.Name -eq 'Code.exe' -or $c.Name -eq 'Code - Insiders.exe') { 'vscode' }",
  "elseif ($c.Name -eq 'claude.exe') { 'desktop' }",
  "else { 'other' };",
  '$word = Come $h } }'
);

/**
 * It gets the folder. Explorer runs a file that it is given, so the check is a rule of safety, and it stands right
 * before the start. It is in here, and not in the hub, because this one can be ended: a drive can hang.
 */
export const OPEN_FOLDER = script(
  // In UTF-8, whatever the code page of a console is.
  "$d = (New-Object IO.StreamReader([Console]::OpenStandardInput())).ReadLine().Replace('/', '\\');",
  "$word = 'not-local';",
  "if ($d -match '^[A-Za-z]:\\\\') {",
  '$type = (New-Object IO.DriveInfo($d.Substring(0, 1))).DriveType;',
  "if ($type -eq 'NoRootDirectory') { $word = 'no-folder' } elseif ($type -eq 'Fixed') {",
  "if (-not [IO.Directory]::Exists($d)) { $word = 'no-folder' } else {",
  "$word = 'asked'; $program = 'file-manager';",
  '$w = (New-Object -ComObject Shell.Application).Windows();',
  '$old = @($w | ForEach-Object { $_.HWND });',
  "$explorer = [Environment]::GetFolderPath('Windows') + '\\explorer.exe';",
  'Start-Process -FilePath $explorer -ArgumentList ([char]34 + $d + [char]34);',
  '$h = 0;',
  'for ($n = 0; $n -lt 30 -and $h -eq 0; $n++) {',
  'Start-Sleep -Milliseconds 100;',
  // Each tab is in this list, with the handle of its window. So one more is a new window or a new tab.
  '$now = @($w | ForEach-Object { $_.HWND });',
  'foreach ($x in $now) { if (@($now -eq $x).Count -gt @($old -eq $x).Count) { $h = $x } } };',
  'if ($h -ne 0) { $word = Come $h } } } }'
);

export const showWindowCommand = (env: Env) => powerShell(env, SHOW_WINDOW);
export const openFolderCommand = (env: Env) => powerShell(env, OPEN_FOLDER);
