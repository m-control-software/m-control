// Temporary, for the trial of B-142: removed with the folder probe/. One program, three roles:
//   hands                          a finger, a mouse and the questions to Windows, one command for each line of its input
//   form <title> <x> <y> [quiet]   a window that does what it is told when it is clicked. quiet: WS_EX_NOACTIVATE
//   set <hwnd> | switch <hwnd> | allow   one request, and an end
// The hands are a program of their own, so that the window that is clicked got its input from Windows and sent none.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public static class W
{
    public delegate bool EnumProc(IntPtr h, IntPtr l);
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
    [DllImport("user32.dll", SetLastError = true)] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool AllowSetForegroundWindow(uint pid);
    [DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr h, bool alt);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc p, IntPtr l);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint c);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint c);
    [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern uint RegisterWindowMessage(string s);
    [DllImport("user32.dll")] public static extern bool RegisterShellHookWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll", SetLastError = true)] public static extern bool SystemParametersInfo(uint a, uint b, ref uint c, uint d);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool SystemParametersInfo(uint a, uint b, IntPtr c, uint d);
    [DllImport("kernel32.dll", SetLastError = true)] public static extern bool AttachConsole(uint pid);
    [DllImport("kernel32.dll")] public static extern bool FreeConsole();
    [DllImport("kernel32.dll")] public static extern IntPtr GetConsoleWindow();
    [StructLayout(LayoutKind.Sequential)] public struct MI { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public MI m; }
    [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] i, int size);
    [StructLayout(LayoutKind.Sequential)] public struct PI
    {
        public uint pointerType, pointerId, frameId, pointerFlags; public IntPtr sourceDevice, hwndTarget;
        public POINT pixel, himetric, pixelRaw, himetricRaw; public uint time, historyCount; public int inputData;
        public uint keyStates; public ulong performanceCount; public int buttonChange;
    }
    [StructLayout(LayoutKind.Sequential)] public struct PTI { public PI p; public uint touchFlags, touchMask; public RECT c, cr; public uint orientation, pressure; }
    [DllImport("user32.dll", SetLastError = true)] public static extern bool InitializeTouchInjection(uint max, uint mode);
    [DllImport("user32.dll", SetLastError = true)] public static extern bool InjectTouchInput(uint count, [In] PTI[] contacts);

    public static string Text(IntPtr h) { StringBuilder s = new StringBuilder(200); GetWindowText(h, s, 200); return s.ToString(); }
    public static string Class(IntPtr h) { StringBuilder s = new StringBuilder(200); GetClassName(h, s, 200); return s.ToString(); }
    public static uint Pid(IntPtr h) { uint p; GetWindowThreadProcessId(h, out p); return p; }
    public static string Name(uint pid) { try { return Process.GetProcessById((int)pid).ProcessName; } catch { return "?"; } }
    public static IntPtr H(string s) { return new IntPtr(long.Parse(s)); }
    public static string Describe(IntPtr h)
    {
        if (h == IntPtr.Zero) return "0|0|nobody|||";
        uint p = Pid(h);
        return h.ToInt64() + "|" + p + "|" + Name(p) + "|" + Class(h) + "|" + (IsIconic(h) ? "minimised" : "") + "|" + Text(h);
    }
}

public sealed class Clicked : Form
{
    public string Armed = "none";
    private readonly bool quiet;
    public Clicked(string title, int x, int y, bool quiet)
    {
        this.quiet = quiet;
        Text = title;
        StartPosition = FormStartPosition.Manual;
        Bounds = new Rectangle(x, y, 250, 200);
        MouseClick += delegate { Console.WriteLine("clicked " + Act()); };
    }
    protected override CreateParams CreateParams
    {
        get { CreateParams c = base.CreateParams; if (quiet) c.ExStyle |= 0x08000000 | 8; return c; }
    }
    protected override bool ShowWithoutActivation { get { return quiet; } }
    // What the taskbar is told: HSHELL_FLASH for a button that flashes.
    private uint told;
    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        told = W.RegisterWindowMessage("SHELLHOOK");
        W.RegisterShellHookWindow(Handle);
    }
    protected override void WndProc(ref Message m)
    {
        if (told != 0 && m.Msg == told && (m.WParam.ToInt64() & 0xFFFF) == 0x8006) Console.WriteLine("flash " + m.LParam.ToInt64());
        base.WndProc(ref m);
    }
    private string Act()
    {
        string[] w = Armed.Split(new[] { '|' });
        switch (w[0])
        {
            case "set": return "set " + W.SetForegroundWindow(W.H(w[1]));
            case "allow": return "allow " + W.AllowSetForegroundWindow(0xFFFFFFFF);
            case "timeout": bool ok = W.SystemParametersInfo(0x2001, 0, new IntPtr(int.Parse(w[1])), 0); return "timeout " + ok + " " + Marshal.GetLastWin32Error();
            case "start":
                ProcessStartInfo s = new ProcessStartInfo(w[1], w[2]);
                s.UseShellExecute = false;
                Process.Start(s);
                return "start";
            default: return "none";
        }
    }
}

public static class Front
{
    [STAThread]
    public static int Main(string[] a)
    {
        W.SetProcessDPIAware();
        switch (a[0])
        {
            case "set":
                bool did = W.SetForegroundWindow(W.H(a[1]));
                // Started by a form, it has the output of that form, and that one is asked for lines.
                if (a.Length < 3) Console.WriteLine(did);
                return 0;
            case "showwindow": Console.WriteLine(W.ShowWindow(W.H(a[1]), int.Parse(a[2]))); return 0;
            case "switch": W.SwitchToThisWindow(W.H(a[1]), true); return 0;
            case "allow": Console.WriteLine(W.AllowSetForegroundWindow(0xFFFFFFFF) + " " + Marshal.GetLastWin32Error()); return 0;
            case "form": return Show(a);
            default: return Hands();
        }
    }

    private static int Show(string[] a)
    {
        Clicked f = new Clicked(a[1], int.Parse(a[2]), int.Parse(a[3]), a.Length > 4);
        f.Shown += delegate
        {
            Console.WriteLine("shown " + f.Handle.ToInt64());
            Thread t = new Thread(delegate()
            {
                string line;
                while ((line = Console.ReadLine()) != null) { f.Armed = line; Console.WriteLine("armed"); }
                f.BeginInvoke(new Action(f.Close));
            });
            t.IsBackground = true;
            t.Start();
        };
        Application.Run(f);
        return 0;
    }

    // Every key that comes to Windows, from a person or from a program. A helper that gets its way with a key is seen here.
    private delegate IntPtr Hook(int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] private static extern IntPtr SetWindowsHookEx(int id, Hook h, IntPtr m, uint t);
    [DllImport("user32.dll")] private static extern IntPtr CallNextHookEx(IntPtr h, int code, IntPtr w, IntPtr l);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr GetModuleHandle(string n);
    private static Hook hook;
    private static readonly List<string> keys = new List<string>();
    private static void Listen()
    {
        hook = delegate(int code, IntPtr w, IntPtr l)
        {
            if (code >= 0) lock (keys) keys.Add("vk" + Marshal.ReadInt32(l, 0).ToString("X2") + ((Marshal.ReadInt32(l, 8) & 0x80) != 0 ? "up" : "down") + ((Marshal.ReadInt32(l, 8) & 0x10) != 0 ? " injected" : ""));
            return CallNextHookEx(IntPtr.Zero, code, w, l);
        };
        SetWindowsHookEx(13, hook, GetModuleHandle(null), 0);
        Application.Run();
    }

    [StructLayout(LayoutKind.Sequential)] private struct KI { public uint type; public ushort vk, scan; public uint flags, time; public IntPtr extra; public int pad1, pad2; }
    [DllImport("user32.dll", EntryPoint = "SendInput")] private static extern uint SendKeys(uint n, KI[] i, int size);
    private static string Snap()
    {
        KI[] k = new KI[4];
        ushort[] vk = { 0x5B, 0x27, 0x27, 0x5B };
        for (int i = 0; i < 4; i++) { k[i].type = 1; k[i].vk = vk[i]; k[i].flags = (uint)((i > 1 ? 2 : 0) | 1); }
        return "sent " + SendKeys(4, k, Marshal.SizeOf(typeof(KI)));
    }

    private static int Hands()
    {
        Thread listening = new Thread(Listen);
        listening.IsBackground = true;
        listening.Start();
        string line;
        while ((line = Console.ReadLine()) != null)
        {
            string answer;
            try { answer = Do(line.Split('|')); }
            catch (Exception e) { answer = "FAILED " + e.Message; }
            Console.WriteLine(answer.Replace("\r", " ").Replace("\n", " "));
        }
        return 0;
    }

    private static string Do(string[] w)
    {
        switch (w[0])
        {
            case "click": return Click(int.Parse(w[1]), int.Parse(w[2]));
            case "tap": return Tap(int.Parse(w[1]), int.Parse(w[2]));
            case "front": return W.Describe(W.GetForegroundWindow());
            case "is": return W.Describe(W.H(w[1]));
            case "under": W.POINT p; p.X = int.Parse(w[1]); p.Y = int.Parse(w[2]); return W.Describe(W.GetAncestor(W.WindowFromPoint(p), 2));
            case "move": return W.SetWindowPos(W.H(w[1]), IntPtr.Zero, int.Parse(w[2]), int.Parse(w[3]), int.Parse(w[4]), int.Parse(w[5]), 0x14).ToString();
            case "show": W.ShowWindow(W.H(w[1]), int.Parse(w[2])); return "ok";
            case "close": return W.PostMessage(W.H(w[1]), 0x10, IntPtr.Zero, IntPtr.Zero).ToString();
            case "windows": return Windows();
            case "keys": lock (keys) { string k = keys.Count == 0 ? "none" : string.Join(" ", keys.ToArray()); keys.Clear(); return k; }
            case "snap": return Snap();
            case "rect": W.RECT r; W.GetWindowRect(W.H(w[1]), out r); return r.L + "," + r.T + " " + (r.R - r.L) + "x" + (r.B - r.T);
            case "timeout": uint t = 0; W.SystemParametersInfo(0x2000, 0, ref t, 0); return t.ToString();
            case "settimeout": bool ok = W.SystemParametersInfo(0x2001, 0, new IntPtr(int.Parse(w[1])), 0); return ok + " " + Marshal.GetLastWin32Error();
            case "console": return ConsoleOf(uint.Parse(w[1]));
            case "main": return Process.GetProcessById(int.Parse(w[1])).MainWindowHandle.ToString();
            default: throw new Exception("no such command");
        }
    }

    // What a helper of our own could ask: the console that a process is attached to, and the window that owns it.
    private static string ConsoleOf(uint pid)
    {
        W.FreeConsole();
        if (!W.AttachConsole(pid)) return "no console " + Marshal.GetLastWin32Error();
        IntPtr h = W.GetConsoleWindow();
        IntPtr root = W.GetAncestor(h, 3);
        string s = W.Describe(h) + " visible=" + W.IsWindowVisible(h) + " >> " + W.Describe(root);
        W.FreeConsole();
        return s;
    }

    private static string Windows()
    {
        List<string> all = new List<string>();
        W.EnumWindows(delegate(IntPtr h, IntPtr l)
        {
            W.RECT r;
            W.GetWindowRect(h, out r);
            if (W.IsWindowVisible(h) && W.GetWindow(h, 4) == IntPtr.Zero && r.R > r.L) all.Add(W.Describe(h));
            return true;
        }, IntPtr.Zero);
        return string.Join("\t", all.ToArray());
    }

    private static string Click(int x, int y)
    {
        W.SetCursorPos(x, y);
        Thread.Sleep(30);
        W.INPUT[] both = new W.INPUT[2];
        both[0].m.flags = 2;
        both[1].m.flags = 4;
        uint n = W.SendInput(2, both, Marshal.SizeOf(typeof(W.INPUT)));
        return "sent " + n;
    }

    private static bool ready;
    private static void Touch(int x, int y, uint flags)
    {
        if (!ready && !W.InitializeTouchInjection(1, 1)) throw new Exception("touch " + Marshal.GetLastWin32Error());
        ready = true;
        W.PTI at = new W.PTI();
        at.p.pointerType = 2; at.p.pointerFlags = flags; at.p.pixel.X = x; at.p.pixel.Y = y;
        at.touchMask = 7; at.orientation = 90; at.pressure = 32000;
        at.c.L = x - 2; at.c.R = x + 2; at.c.T = y - 2; at.c.B = y + 2;
        if (!W.InjectTouchInput(1, new[] { at })) throw new Exception("tap " + Marshal.GetLastWin32Error());
    }
    private static string Tap(int x, int y)
    {
        Touch(x, y, 0x10000 | 2 | 4);
        Thread.Sleep(30);
        Touch(x, y, 0x20000 | 2 | 4);
        Thread.Sleep(30);
        Touch(x, y, 0x40000);
        return "sent";
    }
}
