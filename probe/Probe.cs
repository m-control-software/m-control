using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

public static class Probe
{
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int L, T, R, B; }
    [StructLayout(LayoutKind.Sequential)]
    struct POINTER_INFO
    {
        public uint pointerType, pointerId, frameId, pointerFlags;
        public IntPtr sourceDevice, hwndTarget;
        public POINT pixel, himetric, pixelRaw, himetricRaw;
        public uint dwTime, historyCount; public int inputData; public uint keyStates;
        public ulong performanceCount; public int buttonChange;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct POINTER_TOUCH_INFO
    {
        public POINTER_INFO pointer; public uint touchFlags, touchMask; public RECT contact, contactRaw; public uint orientation, pressure;
    }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
    [StructLayout(LayoutKind.Explicit)] struct UNION { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint type; public UNION u; }

    [DllImport("user32.dll", SetLastError = true)] static extern bool InitializeTouchInjection(uint max, uint mode);
    [DllImport("user32.dll", SetLastError = true)] static extern bool InjectTouchInput(uint count, [In] POINTER_TOUCH_INFO[] contacts);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder n, int s);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT p);

    static string log;
    static void Write(string s)
    {
        string line = DateTime.Now.ToString("HH:mm:ss.fff") + " " + s;
        Console.WriteLine(line);
    }
    static string Who(IntPtr w)
    {
        StringBuilder n = new StringBuilder(200); GetClassName(w, n, 200); uint p; GetWindowThreadProcessId(w, out p);
        return w + " " + n + " pid " + p;
    }

    static POINTER_TOUCH_INFO At(int x, int y, uint flags)
    {
        POINTER_TOUCH_INFO c = new POINTER_TOUCH_INFO();
        c.pointer.pointerType = 2; c.pointer.pointerId = 0; c.pointer.pointerFlags = flags;
        c.pointer.pixel.X = x; c.pointer.pixel.Y = y;
        c.touchMask = 7; c.orientation = 90; c.pressure = 32000;
        c.contact.L = x - 2; c.contact.R = x + 2; c.contact.T = y - 2; c.contact.B = y + 2;
        return c;
    }
    const uint INRANGE = 2, INCONTACT = 4, DOWN = 0x10000, UPDATE = 0x20000, UP = 0x40000;
    static bool Touch(int x, int y, uint flags)
    {
        bool ok = InjectTouchInput(1, new POINTER_TOUCH_INFO[] { At(x, y, flags) });
        if (!ok) Write("InjectTouchInput failed: " + Marshal.GetLastWin32Error());
        return ok;
    }
    static bool Tap(int x, int y)
    {
        if (!Touch(x, y, DOWN | INRANGE | INCONTACT)) return false;
        Thread.Sleep(50);
        Touch(x, y, UPDATE | INRANGE | INCONTACT);
        Thread.Sleep(30);
        return Touch(x, y, UP);
    }
    static void Drag(int x, int y, int dy)
    {
        if (!Touch(x, y, DOWN | INRANGE | INCONTACT)) return;
        for (int i = 1; i <= 20; i++) { Thread.Sleep(15); Touch(x, y + dy * i / 20, UPDATE | INRANGE | INCONTACT); }
        Touch(x, y + dy, UP);
    }
    static void Click(int x, int y)
    {
        SetCursorPos(x, y); Thread.Sleep(50);
        INPUT[] i = new INPUT[2]; i[0].u.mi.flags = 2; i[1].u.mi.flags = 4;
        Write("click sent: " + SendInput(2, i, Marshal.SizeOf(typeof(INPUT))));
    }
    static int sent;
    static volatile bool stop;
    static void Type()
    {
        while (!stop)
        {
            INPUT[] i = new INPUT[2]; i[0].type = i[1].type = 1; i[0].u.ki.vk = i[1].u.ki.vk = 0x41; i[1].u.ki.flags = 2;
            if (SendInput(2, i, Marshal.SizeOf(typeof(INPUT))) == 2) sent++;
            Thread.Sleep(20);
        }
    }

    [STAThread]
    public static int Main(string[] a)
    {
        if (a[0] == "typist")
        {
            Form f = new Form(); f.Text = "typist"; if (a.Length > 2) f.Text = a[2]; f.StartPosition = FormStartPosition.Manual; f.Bounds = new Rectangle(0, 0, 500, 400);
            TextBox t = new TextBox(); t.Multiline = true; t.Dock = DockStyle.Fill; f.Controls.Add(t);
            System.Windows.Forms.Timer timer = new System.Windows.Forms.Timer(); timer.Interval = 100;
            f.Activated += delegate { File.AppendAllText(a[1] + ".log", DateTime.Now.ToString("HH:mm:ss.fff") + " typist activated\r\n"); };
            f.Deactivate += delegate { File.AppendAllText(a[1] + ".log", DateTime.Now.ToString("HH:mm:ss.fff") + " typist DEACTIVATED\r\n"); };
            timer.Tick += delegate { try { File.WriteAllText(a[1], t.TextLength.ToString()); } catch (IOException) { } if (File.Exists(a[1] + ".stop")) f.Close(); };
            timer.Start(); Application.Run(f); return 0;
        }
        if (a[0] == "extras")
        {
            InitializeTouchInjection(1, 1);
            int had = int.Parse(File.ReadAllText(a[1]));
            Thread t2 = new Thread(Type); t2.Start(); IntPtr l2 = IntPtr.Zero;
            Thread w2 = new Thread(delegate() { while (!stop) { IntPtr now = GetForegroundWindow(); if (now != l2) Write("FOREGROUND -> " + Who(now)); l2 = now; Thread.Sleep(1); } }); w2.Start();
            Thread.Sleep(500);
            foreach (string what in new string[] { "select 500", "select again 500", "confirm 560", "ok 560", "window.focus 620", "plain 100" })
            {
                int y = int.Parse(what.Substring(what.LastIndexOf(' ') + 1)); POINT q; q.X = 100; q.Y = y;
                Write("tap: " + what + " on " + Who(WindowFromPoint(q))); Tap(100, y); Thread.Sleep(1500);
            }
            // confirm() is in the middle at the top: its OK cannot be known, so Escape is not sent to it
            int got = int.Parse(File.ReadAllText(a[1])) - had; Write("sent " + sent + " arrived " + got);
            File.WriteAllText(a[1] + ".stop", ""); Write("typist is told to close"); Thread.Sleep(2500);
            Write("after the close: " + Who(GetForegroundWindow()));
            if (File.Exists(a[2])) { Write("the other has " + File.ReadAllText(a[2])); File.WriteAllText(a[2] + ".stop", ""); Write("the other is told to close"); Thread.Sleep(2500); Write("after the close: " + Who(GetForegroundWindow())); }
            stop = true; t2.Join(); w2.Join(); return 0;
        }
        string typed = a[1]; bool mouse = a.Length > 2 && a[2] == "mouse";
        if (a[0] == "click") { Click(200, 250); Thread.Sleep(500); Write("foreground " + Who(GetForegroundWindow())); return 0; }
        Write("screen " + GetSystemMetrics(0) + "x" + GetSystemMetrics(1) + " digitizer " + GetSystemMetrics(94) + " foreground " + Who(GetForegroundWindow()));
        if (!InitializeTouchInjection(1, 1)) Write("InitializeTouchInjection failed: " + Marshal.GetLastWin32Error());
        int before = int.Parse(File.ReadAllText(typed));
        Thread typing = new Thread(Type); typing.Start();
        IntPtr last = IntPtr.Zero;
        Thread watch = new Thread(delegate() { while (!stop) { IntPtr now = GetForegroundWindow(); if (now != last) Write("FOREGROUND -> " + Who(now)); last = now; Thread.Sleep(1); } });
        watch.Start();
        Thread.Sleep(2000);
        POINT p; p.X = 100; p.Y = 100; Write("under the finger: " + Who(WindowFromPoint(p)));
        for (int i = 0; i < 8; i++)
        {
            if (mouse) Click(100 + i * 5, 100); else { Write("tap " + i); Tap(100 + i * 5, 100); }
            Thread.Sleep(700);
        }
        if (!mouse) { Write("tap into the text field"); Tap(480, 190); Thread.Sleep(700); Write("drag"); Drag(300, 500, -300); Thread.Sleep(700); }
        stop = true; typing.Join(); watch.Join(); Thread.Sleep(1000);
        Write("letters sent " + sent + ", arrived " + (int.Parse(File.ReadAllText(typed)) - before));
        return 0;
    }
}
