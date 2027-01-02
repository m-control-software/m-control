// Temporary, for the trial of B-142: which way brings the window of another program to the front. CI on Windows only: it
// clicks on the real screen. Removed with the folder probe/ before the build is handed in.
import { spawn, spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

if (process.platform !== 'win32' || process.env.CI !== 'true') {
  console.log('This trial runs in CI on Windows only.');
  process.exit(0);
}
const here = fileURLToPath(new URL('.', import.meta.url));
const windows = process.env.SystemRoot;
const ps = join(windows, 'System32/WindowsPowerShell/v1.0/powershell.exe');
const explorer = join(windows, 'explorer.exe');
const env = { ...process.env };
for (const key of Object.keys(env))
  if (/^psmodulepath$/i.test(key)) delete env[key];
const box = realpathSync.native(mkdtempSync(join(tmpdir(), 'b142-')));
const RUNS = 3;
const began = Date.now();
const say = (text) =>
  console.log(`[${((Date.now() - began) / 1000).toFixed(0)}s] ${text}`);
const ended = [];

function compile(out, target) {
  const csc = join(windows, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const got = spawnSync(
    csc,
    [
      '/nologo',
      '/platform:x64',
      `/target:${target}`,
      `/out:${out}`,
      join(here, 'Front.cs'),
    ],
    { encoding: 'utf8' }
  );
  if (got.status !== 0) throw new Error(got.stdout + got.stderr);
  return out;
}
const tool = compile(join(box, 'front.exe'), 'exe');
// Without a console: a program that a form starts would open one, and take the front with it.
const quietTool = compile(join(box, 'frontw.exe'), 'winexe');

/** A program that answers each line with a line. */
function talk(file, args, options = {}) {
  const child = spawn(file, args, {
    stdio: ['pipe', 'pipe', 'inherit'],
    // Hidden, Windows hides the first window of the program too.
    windowsHide: file === tool,
    ...options,
  });
  ended.push(() => child.kill());
  const lines = [];
  const waiting = [];
  const flashes = [];
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (line.startsWith('flash ')) flashes.push(line.slice(6));
    else if (waiting.length) waiting.shift()(line);
    else lines.push(line);
  });
  const next = (ms = 8000) =>
    lines.length
      ? Promise.resolve(lines.shift())
      : new Promise((resolve) => {
          const mine = (line) => (clearTimeout(timer), resolve(line));
          const timer = setTimeout(
            () => (
              waiting.splice(waiting.indexOf(mine), 1),
              resolve('NOTHING')
            ),
            ms
          );
          waiting.push(mine);
        });
  const ask = (line) => (child.stdin.write(`${line}\n`), next());
  return { child, next, ask, flashes, drop: () => lines.splice(0) };
}
const hands = talk(tool, ['hands']);
const read = (line) => {
  const [hwnd, pid, name, kind, state, ...title] = String(line).split('|');
  return { hwnd, pid: Number(pid), name, kind, state, title: title.join('|') };
};
const front = async () => read(await hands.ask('front'));
const allWindows = async () =>
  (await hands.ask('windows')).split('\t').map(read);

async function form(title, x, y, quiet) {
  const it = talk(quietTool, [
    'form',
    title,
    String(x),
    String(y),
    ...(quiet ? ['quiet'] : []),
  ]);
  const line = await it.next();
  return { ...it, hwnd: line.split(' ')[1], x: x + 120, y: y + 120 };
}

// Two places where the hub can stand: a child of this script, and a process that Windows starts for nobody here (WMI), as at the
// logon. The second one is used unless a row says otherwise.
async function startHost(name) {
  const file = join(box, `host-${name}`);
  const command = `"${process.execPath}" "${join(here, 'host.cjs')}" "${file}"`;
  if (name === 'child')
    ended.push(
      (
        (child) => () =>
          child.kill()
      )(
        spawn(process.execPath, [join(here, 'host.cjs'), file], {
          stdio: 'ignore',
          windowsHide: true,
        })
      )
    );
  else {
    const got = spawnSync(
      ps,
      [
        '-NoProfile',
        '-Command',
        `$s = New-CimInstance -ClassName Win32_ProcessStartup -ClientOnly -Property @{ ShowWindow = [uint16]0 }; (Invoke-CimMethod Win32_Process -MethodName Create -Arguments @{ CommandLine = '${command}'; ProcessStartupInformation = $s }).ReturnValue`,
      ],
      { env, encoding: 'utf8' }
    );
    say(`the host that Windows starts: ${got.stdout.trim()} ${got.stderr}`);
  }
  for (let i = 0; i < 100 && !existsSync(file); i++) await pause(100);
  await pause(200);
  const [port, pid] = readFileSync(file, 'utf8').split(' ');
  say(
    `host ${name}: process ${pid}, session ${spawnSync(ps, ['-NoProfile', '-Command', `(Get-Process -Id ${pid}).SessionId`], { env, encoding: 'utf8' }).stdout.trim()}, own session ${spawnSync(ps, ['-NoProfile', '-Command', '(Get-Process -Id $PID).SessionId'], { env, encoding: 'utf8' }).stdout.trim()}`
  );
  ended.push(() => {
    try {
      process.kill(Number(pid));
    } catch {
      // It has ended.
    }
  });
  return async (body) =>
    (
      await fetch(`http://127.0.0.1:${port}/`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
    ).json();
}
const hosts = {
  child: await startHost('child'),
  windows: await startHost('windows'),
};
const program = (file, args, host = 'windows') => hosts[host]({ file, args });
const shell = (script) =>
  program(ps, ['-NoProfile', '-NonInteractive', '-Command', script]);

const table = [];
const print = () => {
  console.log(
    '\n| Row | From | Way | In front before the helper | In front after 200 ms | after 1.2 s | Taskbar flashed | Keys that were sent | The helper said | ms |\n|---|---|---|---|---|---|---|---|---|---|'
  );
  for (const r of table)
    console.log(
      `| ${r.row} | ${r.from} | ${r.way} | ${r.held.join(', ')} | ${r.soon.join(', ')} | ${r.late.join(', ')} | ${r.flash.join(', ')} | ${r.keys.join(', ')} | ${r.said.join(', ')} | ${r.ms.join(', ')} |`
    );
};

// The terminal of the runner covers the screen. It is hidden, or every click goes there.
for (const w of await allWindows())
  if (w.name === 'WindowsTerminal')
    say(
      `the terminal of the runner is hidden: ${await hands.ask(`show|${w.hwnd}|0`)}`
    );
await pause(500);
const F = await form('F is clicked', 0, 0);
const K = await form('K has the keyboard', 260, 0);
const T = await form('T is wanted', 520, 0);
const Q = await form('Q never activates', 780, 0, true);
await hands.ask(`move|${Q.hwnd}|780|0|240|200`);
const tPid = T.child.pid;

/** Arms a form, clicks it, and gives what it did. */
async function click(it, armed = 'none', how = 'click') {
  await it.ask(armed);
  it.drop();
  const under = read(await hands.ask(`under|${it.x}|${it.y}`));
  if (under.hwnd !== it.hwnd)
    throw new Error(`the click would hit ${under.name} ${under.title}`);
  await hands.ask(`${how}|${it.x}|${it.y}`);
  return it.next(3000);
}

/** One way, some times. `target` is what shall come. */
async function row(name, from, way, tap, act, { target = T, before } = {}) {
  const r = {
    row: name,
    from,
    way,
    soon: [],
    late: [],
    flash: [],
    said: [],
    ms: [],
    held: [],
    keys: [],
  };
  for (let i = 0; i < RUNS; i++) {
    await hands.ask(`show|${target.hwnd}|4`);
    await click(K);
    await before?.();
    K.flashes.length = 0;
    await hands.ask('keys');
    const did = await tap();
    r.held.push((await front()).title.slice(0, 18));
    const got = act ? await act(did) : { out: did, ms: 0 };
    await pause(200);
    const soon = await front();
    await pause(1000);
    const late = await front();
    const word = (w) =>
      w.hwnd === target.hwnd
        ? w.state
          ? 'YES but minimised'
          : 'YES'
        : `no (${w.name})`;
    r.keys.push(await hands.ask('keys'));
    r.soon.push(word(soon));
    r.late.push(word(late));
    r.flash.push(K.flashes.includes(target.hwnd) ? 'yes' : 'no');
    // A window as large as the screen would take the next click.
    if (before) await hands.ask(`show|${target.hwnd}|9`);
    r.said.push(
      `${act && did !== 'clicked none' ? `${did}; ` : ''}${got.out.slice(0, 90)}`
    );
    r.ms.push(got.ms);
  }
  table.push(r);
  say(
    `${r.row} ${r.from} ${r.way}: held by ${r.held.join(', ')} | ${r.soon.join(', ')} | ${r.late.join(', ')} | flash ${r.flash.join(', ')} | ${r.keys.join(', ')} | ${r.said.join(', ')} | ${r.ms.join(', ')}`
  );
}

const plain =
  (t = T) =>
  () =>
    program(tool, ['set', t.hwnd]);
const wsh =
  (pid = tPid) =>
  () =>
    shell(`(New-Object -ComObject WScript.Shell).AppActivate(${pid})`);
const vb =
  (pid = tPid) =>
  () =>
    shell(
      `Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.Interaction]::AppActivate(${pid}); 'asked'`
    );
const UIA =
  'Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $e = [Windows.Automation.AutomationElement]';
const focus =
  (t = T) =>
  () =>
    shell(`${UIA}::FromHandle([IntPtr]${t.hwnd}); $e.SetFocus(); 'asked'`);
const normal =
  (t = T) =>
  () =>
    shell(
      `${UIA}::FromHandle([IntPtr]${t.hwnd}); $e.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern).SetWindowVisualState('Normal'); 'asked'`
    );
const maximise =
  (t = T) =>
  async () => {
    await hands.ask(`show|${t.hwnd}|3`);
    // It covers the one that is clicked next. This program may bring that one back: row C0 child.
    await program(tool, ['set', F.hwnd], 'child');
    await pause(300);
  };
const same =
  (t = T) =>
  () =>
    shell(
      `${UIA}::FromHandle([IntPtr]${t.hwnd}); $p = $e.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern); $s = $p.Current.WindowVisualState; if ($s -eq 'Minimized') { $s = 'Normal' }; $p.SetWindowVisualState($s); 'asked ' + $s`
    );
const focusInside =
  (t = T) =>
  () =>
    shell(
      `${UIA}::FromHandle([IntPtr]${t.hwnd}); $c = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::IsKeyboardFocusableProperty, $true); $f = $e.FindFirst('Descendants', $c); $f.SetFocus(); 'asked ' + $f.Current.ClassName`
    );
const showWindow =
  (how, t = T) =>
  () =>
    program(tool, ['showwindow', t.hwnd, String(how)]);
const minimise =
  (t = T) =>
  () =>
    hands.ask(`show|${t.hwnd}|7`);

async function facts() {
  say(
    `the system: ${(await shell("(Get-CimInstance Win32_OperatingSystem).Caption + ' ' + [Environment]::OSVersion.Version + ' ' + $ExecutionContext.SessionState.LanguageMode")).out}`
  );
  say(
    `windows at the start: ${(await allWindows()).map((w) => `${w.name}:${w.kind}:${w.title}`).join(' ; ')}`
  );
  say(
    `wt: ${(await program('where.exe', ['wt'])).out} | code: ${(await program('where.exe', ['code'])).out}`
  );
  const was = await hands.ask('timeout');
  const set = await click(F, 'timeout|200000');
  say(
    `ForegroundLockTimeout was ${was}, set: ${set}, is ${await hands.ask('timeout')}`
  );
  for (const file of [
    'System32/wshom.ocx',
    'System32/UIAutomationCore.dll',
    'Microsoft.NET/Framework64/v4.0.30319/WPF/UIAutomationClient.dll',
    'Microsoft.NET/Framework64/v4.0.30319/WPF/UIAutomationClientsideProviders.dll',
    'Microsoft.NET/Framework64/v4.0.30319/Microsoft.VisualBasic.dll',
  ]) {
    const path = join(windows, file);
    const text = existsSync(path) ? readFileSync(path, 'latin1') : '';
    say(
      `${file}: ${['AttachThreadInput', 'SendInput', 'keybd_event', 'RegisterHotKey', 'SetForegroundWindow', 'SwitchToThisWindow', 'AllowSetForegroundWindow'].filter((n) => text.includes(n)).join(' ')}`
    );
  }
  const il = await shell(
    "Add-Type -AssemblyName Microsoft.VisualBasic; $t = [Microsoft.VisualBasic.Interaction]; foreach ($m in $t.GetMethods('Public,NonPublic,Static')) { if ($m.Name -like 'AppActivate*') { $b = $m.GetMethodBody().GetILAsByteArray(); $c = @(); for ($i = 0; $i -lt $b.Length - 4; $i++) { if ($b[$i] -eq 0x28 -or $b[$i] -eq 0x6F) { try { $c += $m.Module.ResolveMethod([BitConverter]::ToInt32($b, $i + 1)).Name } catch { } } }; $m.Name + '(' + $m.GetParameters()[0].ParameterType.Name + '): ' + ($c -join ' ') } }"
  );
  say(`Interaction.AppActivate calls: ${il.out}`);
}

async function forms() {
  const tapF = (armed) => () => click(F, armed);
  const f = 'F, clicked';
  await row(
    'C0 child, must fail',
    f,
    'a Node that this script started, SetForegroundWindow(T)',
    tapF(),
    () => program(tool, ['set', T.hwnd], 'child')
  );
  await row(
    'C0, must fail',
    f,
    'Node starts a program: SetForegroundWindow(T)',
    tapF(),
    plain()
  );
  await row(
    'C1, must work',
    f,
    'F itself: SetForegroundWindow(T)',
    tapF(`set|${T.hwnd}`)
  );
  await row('P1', f, 'PowerShell: WScript.Shell.AppActivate', tapF(), wsh());
  await row('P2', f, 'PowerShell: Interaction.AppActivate', tapF(), vb());
  await row('P3', f, 'PowerShell: UI Automation SetFocus', tapF(), focus());
  await row('P11a', f, 'PowerShell: window pattern, Normal', tapF(), normal());
  await row('P11b', f, 'the same, T minimised', tapF(), normal(), {
    before: minimise(),
  });
  await row(
    'P11d',
    f,
    'the window pattern with the state that it has',
    tapF(),
    same()
  );
  await row('P11e', f, 'the same, T maximised', tapF(), same(), {
    before: maximise(),
  });
  await hands.ask(`show|${T.hwnd}|9`);
  await row(
    'P14a',
    f,
    'Node starts a program: ShowWindow(T, SW_RESTORE)',
    tapF(),
    showWindow(9)
  );
  await row('P14b', f, 'the same, T minimised', tapF(), showWindow(9), {
    before: minimise(),
  });
  await snapped();
  await row('P1m', f, 'P1, T minimised', tapF(), wsh(), { before: minimise() });
  await row('P2m', f, 'P2, T minimised', tapF(), vb(), { before: minimise() });
  await row('P3m', f, 'P3, T minimised', tapF(), focus(), {
    before: minimise(),
  });
  await row(
    'P13',
    f,
    'Node starts a program: SwitchToThisWindow(T)',
    tapF(),
    () => program(tool, ['switch', T.hwnd])
  );
  await row(
    'P4',
    f,
    'F starts a program: SetForegroundWindow(T)',
    tapF(`start|${quietTool}|set ${T.hwnd} quiet`)
  );
  await row('P5', f, 'F allows any, then P1', tapF('allow'), wsh());
  await row(
    'P5c',
    f,
    'F allows any, then a program: SetForegroundWindow(T)',
    tapF('allow'),
    plain()
  );
  const tapQ = (armed) => () => click(Q, armed, 'tap');
  const q = 'Q tapped, K has the keyboard';
  await row(
    'P6a',
    q,
    'Q itself: SetForegroundWindow(T)',
    tapQ(`set|${T.hwnd}`)
  );
  await row(
    'P6b',
    q,
    'Q starts a program: SetForegroundWindow(T)',
    tapQ(`start|${quietTool}|set ${T.hwnd} quiet`)
  );
  await row('P6c', q, 'Q allows any, then P1', tapQ('allow'), wsh());
  await row(
    'P6d',
    q,
    'Q allows any, then a program: SetForegroundWindow(T)',
    tapQ('allow'),
    plain()
  );
  await row('P6e', q, 'P1 alone', tapQ(), wsh());
}

/** What the window pattern does to a window that the user has snapped to a side, or made as large as the screen. */
async function snapped() {
  for (const [name, call] of [
    ['Normal', normal()],
    ['the state that it has', same()],
  ])
    for (const state of ['snapped', 'maximised']) {
      await hands.ask(`show|${T.hwnd}|9`);
      await click(F, `set|${T.hwnd}`);
      await pause(300);
      const first = await hands.ask(`rect|${T.hwnd}`);
      if (state === 'snapped') await hands.ask('snap');
      else await hands.ask(`show|${T.hwnd}|3`);
      await pause(1200);
      const before = await hands.ask(`rect|${T.hwnd}`);
      const got = await call();
      await pause(700);
      say(
        `window pattern, ${name}, on a window that is ${state}: ${first} > ${before} > ${await hands.ask(`rect|${T.hwnd}`)} (${got.out})`
      );
      // Out of the way of the next click.
      await hands.ask(`show|${T.hwnd}|9`);
      await hands.ask(`move|${T.hwnd}|520|0|250|200`);
      await hands.ask(
        `close|${(await allWindows()).find((w) => /Snap/.test(w.title))?.hwnd ?? 0}`
      );
    }
}

// The page is one button. A tap is a request, and its answer can send the browser to an address of ours.
let onTap;
let onHello;
let answer = 'ok';
const server = createServer((req, res) => {
  if (req.url === '/tap') {
    onTap?.();
    return res.end(answer);
  }
  if (req.url === '/hello') {
    onHello?.();
    return res.end('');
  }
  res.setHeader('content-type', 'text/html');
  res.end(`<!doctype html><title>the page</title><style>*{margin:0}button{width:100vw;height:100vh}</style><button>Show the terminal</button>
<script>document.querySelector('button').onclick=async()=>{const r=await(await fetch('/tap',{method:'POST'})).text();if(r!=='ok')location.href=r};fetch('/hello')</script>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const hello = () =>
  new Promise(
    (resolve) => (
      (onHello = () => resolve(true)),
      setTimeout(() => resolve(false), 30000)
    )
  );
/** A tap on the page, until its request is here. */
const tapPage = (how) => async () => {
  const under = read(await hands.ask('under|250|540'));
  if (!/the page|m-control window/.test(under.title))
    throw new Error(`the tap would hit ${under.name} ${under.title}`);
  const came = new Promise(
    (resolve) => (
      (onTap = () => resolve('the request came')),
      setTimeout(() => resolve('NO REQUEST'), 5000)
    )
  );
  await hands.ask(`${how}|250|540`);
  return came;
};

async function browser(name, file, policy, more) {
  if (!existsSync(file)) return say(`${name} is not here`);
  const reg = (key, value, data) =>
    spawnSync('reg', [
      'add',
      key,
      ...(value ? ['/v', value] : ['/ve']),
      '/t',
      'REG_SZ',
      '/d',
      data,
      '/f',
    ]);
  reg('HKCU\\Software\\Classes\\mprobe', 'URL Protocol', '');
  reg(
    'HKCU\\Software\\Classes\\mprobe\\shell\\open\\command',
    '',
    `"${quietTool}" set ${T.hwnd} quiet`
  );
  // No person is here who could say yes to "Open this program?".
  reg(
    `HKLM\\SOFTWARE\\Policies\\${policy}`,
    'AutoLaunchProtocolsFromOrigins',
    JSON.stringify([{ protocol: 'mprobe', allowed_origins: [origin] }])
  );
  const ready = hello();
  const child = spawn(
    file,
    [
      `--user-data-dir=${join(box, name)}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--do-not-de-elevate',
      '--window-position=0,320',
      '--window-size=500,400',
      `--app=${origin}/`,
    ],
    { stdio: 'ignore' }
  );
  ended.push(() =>
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'])
  );
  if (!(await ready)) return say(`${name} did not show the page`);
  await pause(2500);
  const window = (await allWindows()).find((w) => w.title.includes('the page'));
  await hands.ask(`move|${window.hwnd}|0|320|500|400`);
  const from = `${name}, clicked`;
  const tap = tapPage('click');
  await tap();
  if (more) {
    await more(tap);
    return hands.ask(`close|${window.hwnd}`);
  }
  say(`${name}: in front after a click: ${JSON.stringify(await front())}`);
  await row(
    `P9 C0 ${name}`,
    from,
    'Node starts a program: SetForegroundWindow(T)',
    tap,
    plain()
  );
  await row(`P9 P1 ${name}`, from, 'WScript.Shell.AppActivate', tap, wsh());
  await row(`P9 P2 ${name}`, from, 'Interaction.AppActivate', tap, vb());
  await row(`P9 P3 ${name}`, from, 'UI Automation SetFocus', tap, focus());
  await row(`P9 P11 ${name}`, from, 'window pattern, Normal', tap, normal());
  answer = 'mprobe:now';
  await row(
    `P9 P4 ${name}`,
    from,
    'the page opens our address, and its program: SetForegroundWindow(T)',
    tap
  );
  answer = 'ok';
  await hands.ask(`close|${window.hwnd}`);
  await pause(1000);
}

async function kiosk() {
  const tree = join(box, 'tree');
  mkdirSync(join(tree, 'scripts'), { recursive: true });
  cpSync(
    join(here, '../scripts/kiosk-build.ps1'),
    join(tree, 'scripts/kiosk-build.ps1')
  );
  cpSync(join(here, '../apps/kiosk/src'), join(tree, 'apps/kiosk/src'), {
    recursive: true,
  });
  cpSync(join(here, 'KioskLink.cs'), join(tree, 'apps/kiosk/src/KioskLink.cs'));
  const source = join(tree, 'apps/kiosk/src/Window.cs');
  const text = readFileSync(source, 'utf8');
  // Two changes: it listens to this script, and it leaves room for the other windows.
  const changed = text
    .replace('CreateHandle();', 'CreateHandle(); ProbeLink.Start(this);')
    .replace(
      'new Rectangle(on.X, on.Y, on.Width, on.Height)',
      'new Rectangle(0, 320, 500, 400)'
    );
  writeFileSync(source, changed);
  const folder = join(box, 'window');
  const made = spawnSync(
    ps,
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'RemoteSigned',
      '-File',
      join(tree, 'scripts/kiosk-build.ps1'),
      '-Folder',
      folder,
      '-Yes',
    ],
    { env, encoding: 'utf8' }
  );
  if (made.status !== 0)
    return say(`the window was not made: ${made.stdout} ${made.stderr}`);
  // In place of `mctl hub open`: the way to the page of this script.
  writeFileSync(
    join(box, 'way.html'),
    `<meta http-equiv="refresh" content="0; url=${origin}/#code=none">`
  );
  writeFileSync(
    join(box, 'way.cjs'),
    `console.log(${JSON.stringify(join(box, 'way.html'))})`
  );
  const ready = hello();
  const it = talk(
    join(folder, 'm-control-window.exe'),
    [
      `--node=${process.execPath}`,
      `--mctl=${join(box, 'way.cjs')}`,
      '--screen=\\\\.\\DISPLAY1',
    ],
    { env: { ...env, LOCALAPPDATA: box } }
  );
  if (!(await ready))
    return say(
      `the window shows no page: ${readFileSync(join(folder, 'window.log'), 'utf8')}`
    );
  await pause(2500);
  const from = 'window of B-108, tapped, K has the keyboard';
  const tap = tapPage('tap');
  const then = (line, next) => async () => {
    const said = await it.ask(line);
    if (!next) return { out: said, ms: 0 };
    const got = await next();
    return { out: `${said}; ${got.out}`, ms: got.ms };
  };
  await click(K);
  say(
    `a tap there: ${await tap()}, in front: ${JSON.stringify(await front())}`
  );
  await row(
    'P10a',
    from,
    'its own process: SetForegroundWindow(T)',
    tap,
    then(`set|${T.hwnd}`)
  );
  await row('P10b', from, 'it allows any, then P1', tap, then('allow', wsh()));
  await row(
    'P10c',
    from,
    'it allows any, then a program: SetForegroundWindow(T)',
    tap,
    then('allow', plain())
  );
  await row('P10d', from, 'P1 alone', tap, wsh());
  await row('P10e', from, 'P2 alone', tap, vb());
  await row('P10f', from, 'P3 alone', tap, focus());
  for (let i = 0; i < RUNS; i++) {
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    await click(K);
    await tap();
    const said = await it.ask('allow');
    await hosts.windows({ file: explorer, args: [`"${box}"`], loose: true });
    await pause(2500);
    const made = (await allWindows()).find((w) => !before.has(w.hwnd));
    const now = await front();
    say(
      `folder from the window of B-108, ${said}, then explorer.exe, run ${i + 1}: in front: ${made && now.hwnd === made.hwnd ? 'YES' : `no (${now.name})`}`
    );
    if (made) await hands.ask(`close|${made.hwnd}`);
    await pause(1500);
  }
  await row('P10h', from, 'window pattern, Normal', tap, normal());
  await row(
    'P10g',
    'the same, clicked with the mouse',
    'its own process: SetForegroundWindow(T)',
    tapPage('click'),
    then(`set|${T.hwnd}`)
  );
  it.child.stdin.write('end\n');
  await pause(1500);
}

/** What `explorer.exe "<path>"` does, and whether its window is in front. */
async function folders(tap) {
  const root = join(box, 'folders');
  const dirs = [
    'plain',
    'a b, c & d; e %TEMP% (f)',
    '-x',
    'tool.exe',
    'link.lnk',
    'twin',
    'twin2',
    'script.cmd',
    'x.{21EC2020-3AEA-1069-A2DD-08002B30309D}',
  ];
  for (const d of dirs) mkdirSync(join(root, d), { recursive: true });
  const mark = join(root, 'RAN.txt');
  const script = `@echo ran %~nx0>>"${mark}"\r\n`;
  for (const f of ['twin.cmd', 'file.cmd'])
    writeFileSync(join(root, f), script);
  cpSync(quietTool, join(root, 'twin2.exe'));
  writeFileSync(join(root, 'note.txt'), 'x');
  await shell(
    `$l = (New-Object -ComObject WScript.Shell).CreateShortcut('${join(root, 'to-plain.lnk')}'); $l.TargetPath = '${join(root, 'plain')}'; $l.Save()`
  );
  const tries = [
    ...dirs.map((d) => [d, join(root, d)]),
    ['plain with a backslash at the end', `${join(root, 'plain')}\\`],
    ['twin with a backslash at the end', `${join(root, 'twin')}\\`],
    ['twin2 with a backslash at the end', `${join(root, 'twin2')}\\`],
    ['C:\\', 'C:\\'],
    ['<root>\\plain\\..\\..', `${join(root, 'plain')}\\..\\..`],
    ['with slashes', join(root, 'plain').replaceAll('\\', '/')],
    ['not there', join(root, 'gone')],
    ['a shortcut to a folder', join(root, 'to-plain.lnk')],
    ['a file: note.txt', join(root, 'note.txt')],
    ['a file: file.cmd', join(root, 'file.cmd')],
    [
      'a file: file.cmd, with a backslash at the end',
      `${join(root, 'file.cmd')}\\`,
    ],
    [
      'a file: note.txt, with a backslash at the end',
      `${join(root, 'note.txt')}\\`,
    ],
    [
      'a shortcut, with a backslash at the end',
      `${join(root, 'to-plain.lnk')}\\`,
    ],
    ['not there, with a backslash at the end', `${join(root, 'gone')}\\`],
  ];
  console.log(
    '\n| explorer.exe "<path>" | The new window | In front | ms | Something ran |\n|---|---|---|---|---|'
  );
  const ran = () =>
    existsSync(mark)
      ? readFileSync(mark, 'utf8').trim().split(/\s*\n/).length
      : 0;
  for (const [name, path] of tries) {
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    const ranBefore = ran();
    await click(K);
    await tap();
    const start = Date.now();
    await hosts.windows({ file: explorer, args: [`"${path}"`], loose: true });
    let made;
    while (!made && Date.now() - start < 6000) {
      await pause(100);
      made = (await allWindows()).find(
        (w) => !before.has(w.hwnd) && w.title !== ''
      );
    }
    const ms = Date.now() - start;
    await pause(700);
    const now = await front();
    console.log(
      `| ${name} | ${made ? `${made.name} ${made.kind} "${made.title.replaceAll(box, '<box>')}"` : 'none'} | ${made && now.hwnd === made.hwnd ? 'YES' : `no (${now.name})`} | ${ms} | ${ran() > ranBefore ? 'YES' : 'no'} |`
    );
    for (const w of await allWindows())
      if (!before.has(w.hwnd)) await hands.ask(`close|${w.hwnd}`);
    for (
      let i = 0;
      i < 40 && (await allWindows()).some((w) => !before.has(w.hwnd));
      i++
    )
      await pause(100);
  }
  console.log('');
}

/** What the helper of the design would do, as its decision 1 and 2 say. */
const helper = (pid, call) =>
  shell(
    `$w = [Diagnostics.Stopwatch]::StartNew(); $id = ${pid}; $b = $null; $h = 0; $n = ''; for ($i = 0; $i -lt 8; $i++) { $c = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $id); if ($null -eq $c -or $c.Name -eq 'explorer.exe') { break }; if ($null -ne $b -and $c.CreationDate -gt $b) { break }; $b = $c.CreationDate; $n += $c.Name + '>'; $h = (Get-Process -Id $id).MainWindowHandle; if ($h -ne 0) { break }; $id = $c.ParentProcessId }; $n += ' walk ' + $w.ElapsedMilliseconds; if ($h -eq 0) { $n + ' not-found'; exit }; $a = ${call}; Start-Sleep -Milliseconds 200; Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $f = [Windows.Automation.AutomationElement]::FocusedElement.Current.ProcessId; $n + ' asked ' + $a + ' pid ' + $id + ' focus ' + $f + ' ' + (Get-Process -Id $f).ProcessName + ' all ' + $w.ElapsedMilliseconds`
  );

async function consoles() {
  const sleep = join(box, 'sleep.cjs');
  writeFileSync(
    sleep,
    `require('fs').writeFileSync(process.argv[2], String(process.pid)); setInterval(() => {}, 1e6);`
  );
  const wt = (await program('where.exe', ['wt'])).out.includes('wt.exe');
  const inner = (file) => [
    'powershell.exe',
    '-NoProfile',
    '-NoExit',
    '-Command',
    `node '${sleep}' '${file}'`,
  ];
  const kinds = [
    ['conhost by name', (f) => ['conhost.exe', ...inner(f)]],
    ['the default terminal', (f) => inner(f)],
    ...(wt
      ? [
          ['Windows Terminal', (f) => ['wt.exe', '-w', 'new', ...inner(f)]],
          [
            'Windows Terminal, a second window',
            (f) => ['wt.exe', '-w', 'new', ...inner(f)],
          ],
        ]
      : []),
  ];
  for (const [name, args] of kinds) {
    const file = join(box, `pid-${name.replace(/\W+/g, '-')}`);
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    spawn(
      process.env.ComSpec,
      [
        '/d',
        '/c',
        'start',
        '""',
        ...args(file).map((a) => (a.includes(' ') ? `"${a}"` : a)),
      ],
      {
        env,
        windowsVerbatimArguments: true,
        windowsHide: true,
        stdio: 'ignore',
      }
    );
    for (let i = 0; i < 100 && !existsSync(file); i++) await pause(100);
    await pause(1500);
    if (!existsSync(file)) {
      say(`${name}: nothing started`);
      continue;
    }
    const pid = Number(readFileSync(file, 'utf8'));
    const made = (await allWindows()).filter((w) => !before.has(w.hwnd));
    say(
      `${name}: windows ${made.map((w) => `${w.hwnd}:${w.pid}:${w.name}:${w.kind}`).join(' ; ')}`
    );
    say(
      `${name}: the parents: ${(await shell(`$id = ${pid}; for ($i = 0; $i -lt 8; $i++) { $c = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $id); if ($null -eq $c) { '(' + $id + ' has ended)'; break }; $c.Name + ' ' + $id + ' window ' + (Get-Process -Id $id).MainWindowHandle + ' >'; $id = $c.ParentProcessId }`)).out}`
    );
    say(`${name}: by its console: ${await hands.ask(`console|${pid}`)}`);
    const target = made[0];
    if (!target) continue;
    await hands.ask(`move|${target.hwnd}|520|320|480|380`);
    await row(
      `P7 ${name}`,
      'F, clicked',
      'the helper of the design, with P1',
      () => click(F),
      () =>
        helper(
          pid,
          `(New-Object -ComObject WScript.Shell).AppActivate([int]$id)`
        ),
      { target }
    );
    await row(
      `P7b ${name}`,
      'F, clicked',
      'F brings it, then the helper asks',
      () => click(F, `set|${target.hwnd}`),
      () => helper(pid, `'nothing'`),
      { target }
    );
    await row(
      `P7d ${name}`,
      'F, clicked',
      'window pattern, the state that it has',
      () => click(F),
      same(target),
      { target }
    );
    await row(
      `P7e ${name}`,
      'F, clicked',
      'UI Automation SetFocus on what is inside',
      () => click(F),
      focusInside(target),
      { target }
    );
    if (name.startsWith('Windows Terminal'))
      await row(
        `P11w ${name}`,
        'F, clicked',
        'wt.exe -w 0 focus-tab -t 0',
        () => click(F),
        () =>
          program(process.env.ComSpec, [
            '/d',
            '/c',
            'wt.exe',
            '-w',
            '0',
            'focus-tab',
            '-t',
            '0',
          ]),
        { target }
      );
    await row(
      `P7c ${name}`,
      'F, clicked',
      'the helper, with UI Automation SetFocus',
      () => click(F),
      focus(target),
      { target }
    );
  }
}

/** The hub that somebody starts in a terminal, as in a checkout: it runs on without that terminal. */
async function terminal() {
  const file = join(box, 'host-terminal');
  const launcher = join(box, 'launch.cjs');
  writeFileSync(
    launcher,
    `setTimeout(() => { require('child_process').spawn(process.execPath, [${JSON.stringify(join(here, 'host.cjs'))}, ${JSON.stringify(file)}], { detached: true, windowsHide: true, stdio: 'ignore' }).unref(); process.exit(); }, 5000)`
  );
  const before = new Set((await allWindows()).map((w) => w.hwnd));
  await hosts.windows({
    file: process.env.ComSpec,
    args: [
      '/d /c wt.exe -w new powershell.exe -NoProfile -NoExit -Command "node \'' +
        launcher +
        '\'"',
    ],
    loose: true,
  });
  await pause(3500);
  const window = (await allWindows()).find(
    (w) => !before.has(w.hwnd) && w.name === 'WindowsTerminal'
  );
  if (!window) return say('no terminal came');
  await hands.ask(`move|${window.hwnd}|520|320|480|380`);
  await hands.ask('click|700|500');
  say(
    `the terminal in front when the hub is started: ${JSON.stringify(await front())}`
  );
  for (let i = 0; i < 100 && !existsSync(file); i++) await pause(100);
  await pause(300);
  const [port, pid] = readFileSync(file, 'utf8').split(' ');
  hosts.terminal = async (body) =>
    (
      await fetch(`http://127.0.0.1:${port}/`, {
        method: 'POST',
        body: JSON.stringify(body),
      })
    ).json();
  const from = 'F, clicked. The hub was started in a terminal';
  const way = (file_, args) => () => program(file_, args, 'terminal');
  await row(
    'P15a',
    from,
    'SetForegroundWindow(T)',
    () => click(F),
    way(tool, ['set', T.hwnd])
  );
  await row(
    'P15b',
    from,
    'P1',
    () => click(F),
    way(ps, [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `(New-Object -ComObject WScript.Shell).AppActivate(${tPid})`,
    ])
  );
  await hands.ask('click|700|500');
  await pause(300);
  await row(
    'P15c',
    `${from}, which got one more click`,
    'SetForegroundWindow(T)',
    () => click(F),
    way(tool, ['set', T.hwnd])
  );
  await hands.ask(`close|${window.hwnd}`);
  await pause(1500);
  await row(
    'P15d',
    `${from}, which is closed`,
    'SetForegroundWindow(T)',
    () => click(F),
    way(tool, ['set', T.hwnd])
  );
  await row(
    'C0 child, late',
    'F, clicked',
    'a Node that this script started, SetForegroundWindow(T)',
    () => click(F),
    () => program(tool, ['set', T.hwnd], 'child')
  );
  process.kill(Number(pid));
}

/** A program that is started a second time and hands over to the first one, as VS Code does: Chrome, as VS Code is not here. */
async function second() {
  const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const args = [
    `--user-data-dir=${join(box, 'second')}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--do-not-de-elevate',
    '--window-position=520,320',
    '--window-size=480,380',
  ];
  const first = spawn(chrome, [...args, `--app=${origin}/`], {
    stdio: 'ignore',
  });
  ended.push(() =>
    spawnSync('taskkill', ['/pid', String(first.pid), '/t', '/f'])
  );
  await pause(5000);
  for (let i = 0; i < 1; i++) {
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    await click(F);
    K.flashes.length = 0;
    await hosts.windows({
      file: chrome,
      args: [...args.map((a) => `"${a}"`), `--app=${origin}/`],
      loose: true,
    });
    await pause(3000);
    const made = (await allWindows()).filter((w) => !before.has(w.hwnd));
    const now = await front();
    say(
      `a second start of Chrome by the host, run ${i + 1}: new windows ${made.map((w) => w.hwnd + w.name).join(' ')}, in front: ${now.hwnd} ${now.name}, flashed ${K.flashes.join(' ')}`
    );
  }
}

/** Ways to have Windows Terminal come by itself and keep its tab, and which of its windows a session is in. */
async function wt() {
  const host = (line) =>
    hosts.windows({
      file: process.env.ComSpec,
      args: [`/d /c ${line}`],
      loose: true,
    });
  const open = async (a, b) => {
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    await host(
      `wt.exe -w new new-tab --title ${a} --suppressApplicationTitle powershell.exe -NoProfile ; new-tab --title ${b} --suppressApplicationTitle powershell.exe -NoProfile`
    );
    await pause(5000);
    const window = (await allWindows()).find(
      (w) => !before.has(w.hwnd) && w.name === 'WindowsTerminal'
    );
    await hands.ask(`move|${window.hwnd}|520|320|480|380`);
    return window;
  };
  const one = await open('AAA', 'BBB');
  const two = await open('CCC', 'DDD');
  const ways = [
    ['focus-tab', 'focus-tab'],
    ['next and back', 'focus-tab -n ; focus-tab -p'],
    ['tab 0', 'focus-tab -t 0'],
    ['move-focus', 'move-focus first'],
  ];
  const all = async () =>
    `${(await allWindows())
      .filter((w) => w.name === 'WindowsTerminal')
      .map(
        (w) =>
          `${w.hwnd === one.hwnd ? 'one' : w.hwnd === two.hwnd ? 'two' : 'NEW'}:${w.title}${w.state}`
      )
      .join(' ')}`;
  for (const [name, line] of ways)
    for (const state of ['', 'minimised'])
      for (let i = 0; i < RUNS; i++) {
        // The user was last in window one.
        for (const w of [two, one]) {
          await hands.ask(`show|${w.hwnd}|9`);
          await click(F, `set|${w.hwnd}`);
          await pause(200);
        }
        if (state) await hands.ask(`show|${one.hwnd}|7`);
        await click(F);
        const was = await all();
        await hands.ask('keys');
        K.flashes.length = 0;
        await host(`wt.exe -w 0 ${line}`);
        await pause(1500);
        const now = await front();
        say(
          `wt, ${name} ${state}, run ${i + 1}: ${was} > ${await all()}, in front: ${now.hwnd === one.hwnd ? 'ONE' : now.hwnd === two.hwnd ? 'TWO' : now.name} ${now.state}, keys ${await hands.ask('keys')}, flashed ${K.flashes.length}`
        );
        for (const w of await allWindows())
          if (w.name !== 'WindowsTerminal' && !/frontw|explorer/.test(w.name))
            say(`  also there: ${w.name} ${w.title}`);
      }
  const found = await shell(
    `${UIA}::RootElement; $all = [Windows.Automation.Condition]::TrueCondition; $c = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::ClassNameProperty, 'CASCADIA_HOSTING_WINDOW_CLASS'); foreach ($w in $e.FindAll('Children', $c)) { '[' + $w.Current.NativeWindowHandle + ' ' + $w.Current.Name + ':'; foreach ($x in $w.FindAll('Children', $all)) { $x.Current.ClassName + '=' + $x.Current.ProcessId }; ']' }; 'shells:'; Get-CimInstance Win32_Process -Filter 'Name=''powershell.exe'' or Name=''OpenConsole.exe''' | ForEach-Object { $_.Name + ' ' + $_.ProcessId + ' of ' + $_.ParentProcessId }`
  );
  say(`what UI Automation sees in the windows of the terminal: ${found.out}`);
}

/** Ways to have the window of a folder in front. */
async function inFront(tap) {
  const dir = join(box, 'folders');
  mkdirSync(join(dir, 'a folder'), { recursive: true });
  const path = join(dir, 'a folder');
  const pattern = (hwnd) =>
    `${UIA}::FromHandle([IntPtr]${hwnd}); $p = $e.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern); $p.SetWindowVisualState($p.Current.WindowVisualState)`;
  const ways = [
    [
      'explorer.exe',
      () => hosts.windows({ file: explorer, args: [`"${path}"`], loose: true }),
    ],
    [
      'Shell.Application.Open',
      () => shell(`(New-Object -ComObject Shell.Application).Open('${path}')`),
    ],
    ['Start-Process', () => shell(`Start-Process -FilePath '${path}'`)],
    [
      'cmd start',
      () =>
        hosts.windows({
          file: process.env.ComSpec,
          args: [`/d /c start "" "${path}"`],
          loose: true,
        }),
    ],
    [
      'explorer.exe, then the window pattern',
      () => hosts.windows({ file: explorer, args: [`"${path}"`], loose: true }),
      true,
    ],
  ];
  for (const [name, start, more] of ways)
    for (let i = 0; i < RUNS; i++) {
      const before = new Set((await allWindows()).map((w) => w.hwnd));
      await click(K);
      await tap();
      await hands.ask('keys');
      K.flashes.length = 0;
      await start();
      let made;
      for (let j = 0; j < 60 && !made; j++) {
        await pause(100);
        made = (await allWindows()).find(
          (w) => !before.has(w.hwnd) && w.kind === 'CabinetWClass'
        );
      }
      if (more && made) await shell(pattern(made.hwnd));
      await pause(1000);
      const now = await front();
      say(
        `folder, ${name}, run ${i + 1}: ${made ? made.title : 'no window'}, in front: ${made && now.hwnd === made.hwnd ? 'YES' : `no (${now.name})`}, flashed ${made && K.flashes.includes(made.hwnd) ? 'yes' : 'no'}, keys ${await hands.ask('keys')}`
      );
      if (made) await hands.ask(`close|${made.hwnd}`);
      for (
        let j = 0;
        j < 40 && (await allWindows()).some((w) => !before.has(w.hwnd));
        j++
      )
        await pause(100);
    }
}

/** Both helpers as they would be built: the window pattern with the state that the window has, and then the question which window has the focus. */
const COME = (hwnd) =>
  `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes; $A = [Windows.Automation.AutomationElement]; $e = $A::FromHandle([IntPtr]${hwnd}); $p = $e.GetCurrentPattern([Windows.Automation.WindowPattern]::Pattern); $s = $p.Current.WindowVisualState; if ($s -eq 'Minimized') { $s = 'Normal' }; $p.SetWindowVisualState($s); Start-Sleep -Milliseconds 200; $f = $A::FocusedElement; $v = 'behind'; while ($null -ne $f) { if ($f.Current.NativeWindowHandle -eq ${hwnd}) { $v = 'shown'; break }; $f = [Windows.Automation.TreeWalker]::RawViewWalker.GetParent($f) }; $v`;
const showFolder = (path) =>
  shell(
    `$d = '${path.replaceAll("'", "''")}'; $i = New-Object IO.DriveInfo($d.Substring(0, 1)); if ($i.DriveType -ne 'Fixed') { 'not-local'; exit }; if (-not [IO.Directory]::Exists($d)) { 'no-folder'; exit }; $w = (New-Object -ComObject Shell.Application).Windows(); $old = @($w | ForEach-Object { $_.HWND }); Start-Process -FilePath ($env:SystemRoot + '\\explorer.exe') -ArgumentList ([char]34 + $d + [char]34); $h = 0; for ($j = 0; $j -lt 30 -and $h -eq 0; $j++) { Start-Sleep -Milliseconds 100; foreach ($x in $w) { if ($old -notcontains $x.HWND) { $h = $x.HWND } } }; if ($h -eq 0) { 'asked'; exit }; ${COME('$h')}`
  );
async function final(tap) {
  const honest = async (name, got, target) => {
    const now = await front();
    say(
      `final, ${name}: it says "${got.out}" after ${got.ms} ms, in front: ${target && now.hwnd === target.hwnd ? 'YES' : `no (${now.name})`} ${now.state}, keys ${await hands.ask('keys')}`
    );
  };
  const open = async (line) => {
    const before = new Set((await allWindows()).map((w) => w.hwnd));
    await hosts.windows({
      file: process.env.ComSpec,
      args: [`/d /c ${line}`],
      loose: true,
    });
    await pause(5000);
    return (await allWindows()).find((w) => !before.has(w.hwnd));
  };
  for (const [name, line] of [
    ['conhost', 'start "" conhost.exe powershell.exe -NoProfile'],
    ['Windows Terminal', 'wt.exe -w new powershell.exe -NoProfile'],
  ]) {
    const window = await open(line);
    await hands.ask(`move|${window.hwnd}|520|320|480|380`);
    for (const state of ['', 'minimised', 'maximised'])
      for (let i = 0; i < RUNS; i++) {
        await hands.ask(`show|${window.hwnd}|9`);
        if (state === 'minimised') await hands.ask(`show|${window.hwnd}|7`);
        if (state === 'maximised') await hands.ask(`show|${window.hwnd}|3`);
        // The browser over it, as it was before the tap.
        await program(tool, ['set', F.hwnd], 'child');
        await pause(200);
        await program(
          tool,
          [
            'set',
            (await allWindows()).find((w) => w.title.includes('the page')).hwnd,
          ],
          'child'
        );
        await pause(200);
        const size = await hands.ask(`rect|${window.hwnd}`);
        await tap();
        await hands.ask('keys');
        const got = await shell(COME(window.hwnd));
        await honest(
          `${name} ${state} run ${i + 1}, ${size} > ${await hands.ask(`rect|${window.hwnd}`)}`,
          got,
          window
        );
      }
    await hands.ask(`show|${window.hwnd}|7`);
  }
  for (const name of ['a b, c & d; e (f)', "it's ł", 'plain'])
    for (let i = 0; i < RUNS; i++) {
      const path = join(box, 'final', name);
      mkdirSync(path, { recursive: true });
      const before = new Set((await allWindows()).map((w) => w.hwnd));
      await click(K);
      await tap();
      await hands.ask('keys');
      const got = await showFolder(path);
      const made = (await allWindows()).find((w) => !before.has(w.hwnd));
      await honest(
        `folder "${name}" run ${i + 1}, window "${made?.title}"`,
        got,
        made
      );
      if (made) await hands.ask(`close|${made.hwnd}`);
      await pause(1200);
    }
  writeFileSync(join(box, 'final', 'file.cmd'), '@exit');
  say(
    `final, a file: ${(await showFolder(join(box, 'final', 'file.cmd'))).out}; gone: ${(await showFolder(join(box, 'final', 'gone'))).out}; a letter that is not there: ${(await showFolder('Q:\\x')).out}`
  );
  spawnSync('net', ['use', 'X:', '\\\\127.0.0.1\\C$']);
  say(
    `final, a letter of a network, ${existsSync('X:\\') ? 'which is there' : 'WHICH COULD NOT BE MADE'}: ${(await showFolder('X:\\Windows')).out}`
  );
}

let fault;
const wanted = process.argv.slice(2);
for (const [name, part] of [
  ['facts', facts],
  ['forms', forms],
  [
    'chrome',
    () =>
      browser(
        'chrome',
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'Google\\Chrome'
      ),
  ],
  [
    'edge',
    () =>
      browser(
        'edge',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'Microsoft\\Edge'
      ),
  ],
  [
    'folders',
    () =>
      browser(
        'edge',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'Microsoft\\Edge',
        async (tap) => {
          await inFront(tap);
          await folders(tap);
        }
      ),
  ],
  ['kiosk', kiosk],
  ['consoles', consoles],
  [
    'final',
    () =>
      browser(
        'edge',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'Microsoft\\Edge',
        final
      ),
  ],
  ['terminal', terminal],
  ['wt', wt],
  ['second', second],
]) {
  if (wanted.length && !wanted.includes(name)) continue;
  say(`--- ${name}`);
  try {
    await part();
  } catch (err) {
    fault = err;
    say(`${name} FAILED: ${err.stack}`);
  }
}
print();
for (const end of ended) end();
process.exit(fault ? 1 : 0);
