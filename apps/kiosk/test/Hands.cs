// The hands of a user, for scripts/smoke-kiosk.mjs: a window with a text box that somebody types in, and a finger on the
// glass. CI compiles and starts it. It types and taps on the real screen, so never start it on a computer that somebody uses.
//
// Started with the word `consoles` it has no window and no hands: it only looks for the windows of a console that come up until its
// input ends, and then says how many there were. For scripts/smoke-install.mjs.
//
// It reads a command from each line of its input, and answers each with one line:
//   click              clicks into its text box, so that it has the keyboard
//   type               begins to type, a letter about every 100 ms: the looks at the keyboard in between take most of it
//   letters            types on to 50 letters at least, stops, and says `<sent> <arrived>`. `lost-to <window>` stands for every moment without the keyboard
//   tap <x> <y>        a finger, in real pixels
//   mouse <x> <y>      a click. Not within half a second after a finger: Chrome takes it for one that Windows has made from the finger, and drops it
//   drag <x> <y> <dy>  a finger that moves
//   hold <x> <y> <ms>  a finger that stays
//   cpu <process>      how much of the processor this process has used so far, in milliseconds
//   give <title>       gives the keyboard to the window with this title
//   top                keeps its window over all others, so that a click finds it. For scripts/smoke-front.mjs
//   foreground         the title of the window that has the keyboard
//   screen <w> <h>     another resolution. Without numbers: which ones there are
//   end                gives the screen its size back. The end of its input does the same

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows.Forms;

namespace MControl.Kiosk.Tests
{
    public static class Hands
    {
        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int X, Y; }
        [StructLayout(LayoutKind.Sequential)]
        private struct RECT { public int Left, Top, Right, Bottom; }
        [StructLayout(LayoutKind.Sequential)]
        private struct POINTER_INFO
        {
            public uint pointerType, pointerId, frameId, pointerFlags;
            public IntPtr sourceDevice, hwndTarget;
            public POINT pixel, himetric, pixelRaw, himetricRaw;
            public uint time, historyCount;
            public int inputData;
            public uint keyStates;
            public ulong performanceCount;
            public int buttonChange;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct POINTER_TOUCH_INFO
        {
            public POINTER_INFO pointer;
            public uint touchFlags, touchMask;
            public RECT contact, contactRaw;
            public uint orientation, pressure;
        }
        [StructLayout(LayoutKind.Sequential)]
        private struct KEYBDINPUT { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)]
        private struct MOUSEINPUT { public int dx, dy; public uint data, flags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Explicit)]
        private struct UNION { [FieldOffset(0)] public MOUSEINPUT mouse; [FieldOffset(0)] public KEYBDINPUT key; }
        [StructLayout(LayoutKind.Sequential)]
        private struct INPUT { public uint type; public UNION u; }
        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct DEVMODE
        {
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string name;
            public ushort specVersion, driverVersion, size, driverExtra;
            public uint fields;
            public int x, y;
            public uint orientation, fixedOutput;
            public short color, duplex, yResolution, ttOption, collate;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string formName;
            public ushort logPixels;
            public uint bitsPerPel, width, height, flags, frequency;
            public uint icmMethod, icmIntent, mediaType, ditherType, reserved1, reserved2, panningWidth, panningHeight;
        }

        [DllImport("user32.dll", SetLastError = true)] private static extern bool InitializeTouchInjection(uint max, uint mode);
        [DllImport("user32.dll", SetLastError = true)] private static extern bool InjectTouchInput(uint count, [In] POINTER_TOUCH_INFO[] contacts);
        [DllImport("user32.dll", SetLastError = true)] private static extern uint SendInput(uint count, INPUT[] inputs, int size);
        [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern IntPtr FindWindow(string kind, string title);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
        [DllImport("user32.dll")] private static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] private static extern bool SetProcessDPIAware();
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern bool EnumDisplaySettings(string device, int mode, ref DEVMODE found);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int ChangeDisplaySettings(ref DEVMODE mode, uint flags);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int ChangeDisplaySettings(IntPtr none, uint flags);

        private const uint INRANGE = 2, INCONTACT = 4, DOWN = 0x10000, UPDATE = 0x20000, UP = 0x40000;
        private const string Title = "somebody types here";

        private const int AtLeast = 50;

        private static TextBox box;
        private static Form form;
        private static volatile bool isTyping;
        private static Thread typing;
        private static int sent, before;
        private static readonly List<string> lost = new List<string>();

        [STAThread]
        public static void Main(string[] args)
        {
            if (args.Length == 1 && args[0] == "consoles")
            {
                LookForConsoles();
                return;
            }
            SetProcessDPIAware();
            form = new Form();
            form.Text = Title;
            form.StartPosition = FormStartPosition.Manual;
            form.Bounds = new Rectangle(0, 0, 400, 300);
            box = new TextBox();
            box.Multiline = true;
            box.MaxLength = 0;
            box.Dock = DockStyle.Fill;
            form.Controls.Add(box);
            form.Shown += delegate
            {
                Thread reading = new Thread(Read);
                reading.IsBackground = true;
                reading.Start();
            };
            Application.Run(form);
            // The size of before, also when the test has failed in between.
            if (isResized) ChangeDisplaySettings(IntPtr.Zero, 0);
        }

        private delegate bool EnumWindowsProc(IntPtr window, IntPtr data);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc each, IntPtr data);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr window);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr window, StringBuilder text, int size);

        private static void LookForConsoles()
        {
            HashSet<IntPtr> before = new HashSet<IntPtr>(), seen = new HashSet<IntPtr>();
            HashSet<IntPtr> into = before;
            EnumWindowsProc each = delegate(IntPtr window, IntPtr data)
            {
                StringBuilder name = new StringBuilder(100);
                GetClassName(window, name, 100);
                // Of Windows itself, and of the Windows Terminal.
                string kind = name.ToString();
                if ((kind == "ConsoleWindowClass" || kind == "CASCADIA_HOSTING_WINDOW_CLASS") && IsWindowVisible(window)) into.Add(window);
                return true;
            };
            EnumWindows(each, IntPtr.Zero);
            Console.WriteLine("looking");
            into = seen;
            Thread waiting = new Thread(delegate() { Console.In.ReadToEnd(); });
            waiting.Start();
            // Often enough for one that only flashes.
            while (!waiting.Join(10)) EnumWindows(each, IntPtr.Zero);
            seen.ExceptWith(before);
            Console.WriteLine(seen.Count);
        }

        private static void Read()
        {
            string line;
            while ((line = Console.ReadLine()) != null && line != "end")
            {
                string answer;
                try { answer = Do(line.Split(' ')); }
                catch (Exception fault) { answer = "FAILED " + fault.Message; }
                Console.WriteLine(answer);
            }
            isTyping = false;
            form.BeginInvoke(new Action(form.Close));
        }

        private static string Do(string[] words)
        {
            switch (words[0])
            {
                case "click": return Click(200, 200);
                case "mouse": return Click(int.Parse(words[1]), int.Parse(words[2]));
                case "type": return Type();
                case "letters": return Letters();
                case "tap": return Drag(int.Parse(words[1]), int.Parse(words[2]), 0);
                case "drag": return Drag(int.Parse(words[1]), int.Parse(words[2]), int.Parse(words[3]));
                case "hold": return Hold(int.Parse(words[1]), int.Parse(words[2]), int.Parse(words[3]));
                case "cpu":
                    using (Process one = Process.GetProcessById(int.Parse(words[1])))
                        return ((long)one.TotalProcessorTime.TotalMilliseconds).ToString();
                case "give": return Give(string.Join(" ", words, 1, words.Length - 1));
                case "top": form.Invoke(new Action(delegate { form.TopMost = true; })); return "ok";
                case "foreground": return TitleOf(GetForegroundWindow());
                case "screen": return words.Length == 1 ? Sizes() : Resize(uint.Parse(words[1]), uint.Parse(words[2]));
                default: throw new Exception("no such command");
            }
        }

        private static string TitleOf(IntPtr window)
        {
            StringBuilder text = new StringBuilder(300);
            GetWindowText(window, text, 300);
            return window == IntPtr.Zero ? "nobody" : text.ToString();
        }

        private static void Send(params INPUT[] inputs)
        {
            if (SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT))) != inputs.Length)
                throw new Exception("SendInput " + Marshal.GetLastWin32Error());
        }

        private static string Click(int x, int y)
        {
            SetCursorPos(x, y);
            Thread.Sleep(50);
            INPUT[] both = new INPUT[2];
            both[0].u.mouse.flags = 2;
            both[1].u.mouse.flags = 4;
            Send(both);
            Thread.Sleep(300);
            return TitleOf(GetForegroundWindow());
        }

        private static int Length()
        {
            return (int)form.Invoke(new Func<int>(delegate { return box.TextLength; }));
        }

        private static string Type()
        {
            sent = 0;
            lost.Clear();
            before = Length();
            isTyping = true;
            typing = new Thread(delegate()
            {
                INPUT[] key = new INPUT[2];
                key[0].type = key[1].type = 1;
                key[0].u.key.vk = key[1].u.key.vk = 0x41;
                key[1].u.key.flags = 2;
                while (isTyping)
                {
                    Send(key);
                    sent++;
                    // Looked at more often than typed: a loss can be shorter than a letter.
                    for (int i = 0; i < 10; i++)
                    {
                        string who = TitleOf(GetForegroundWindow());
                        if (who != Title && (lost.Count == 0 || lost[lost.Count - 1] != who)) lost.Add(who);
                        Thread.Sleep(2);
                    }
                }
            });
            typing.Start();
            return "ok";
        }

        private static string Letters()
        {
            // What was done meanwhile can be quicker than a few letters, and its effect on the keyboard can come after it.
            while (sent < AtLeast) Thread.Sleep(20);
            isTyping = false;
            typing.Join();
            Thread.Sleep(500);
            string answer = sent + " " + (Length() - before);
            foreach (string who in lost) answer += " lost-to " + who;
            return answer;
        }

        private static bool isFingerReady;

        private static void Touch(int x, int y, uint flags)
        {
            if (!isFingerReady && !InitializeTouchInjection(1, 1)) throw new Exception("InitializeTouchInjection " + Marshal.GetLastWin32Error());
            isFingerReady = true;
            POINTER_TOUCH_INFO at = new POINTER_TOUCH_INFO();
            at.pointer.pointerType = 2;
            at.pointer.pointerFlags = flags;
            at.pointer.pixel.X = x;
            at.pointer.pixel.Y = y;
            at.touchMask = 7;
            at.orientation = 90;
            at.pressure = 32000;
            at.contact.Left = x - 2;
            at.contact.Right = x + 2;
            at.contact.Top = y - 2;
            at.contact.Bottom = y + 2;
            if (!InjectTouchInput(1, new POINTER_TOUCH_INFO[] { at })) throw new Exception("InjectTouchInput " + Marshal.GetLastWin32Error());
        }

        private static string Drag(int x, int y, int dy)
        {
            Touch(x, y, DOWN | INRANGE | INCONTACT);
            int steps = dy == 0 ? 2 : 20;
            for (int i = 1; i <= steps; i++)
            {
                Thread.Sleep(20);
                Touch(x, y + dy * i / steps, UPDATE | INRANGE | INCONTACT);
            }
            Touch(x, y + dy, UP);
            return "ok";
        }

        private static string Hold(int x, int y, int ms)
        {
            Touch(x, y, DOWN | INRANGE | INCONTACT);
            for (Stopwatch held = Stopwatch.StartNew(); held.ElapsedMilliseconds < ms; )
            {
                Thread.Sleep(50);
                Touch(x, y, UPDATE | INRANGE | INCONTACT);
            }
            Touch(x, y, UP);
            return "ok";
        }

        private static string Give(string title)
        {
            IntPtr window = FindWindow(null, title);
            if (window == IntPtr.Zero) throw new Exception("no window has this title");
            bool isGiven = (bool)form.Invoke(new Func<bool>(delegate { return SetForegroundWindow(window); }));
            return (isGiven ? "given" : "refused") + ", and then it was with " + TitleOf(GetForegroundWindow());
        }

        private static string Sizes()
        {
            List<string> all = new List<string>();
            DEVMODE one = new DEVMODE();
            one.size = (ushort)Marshal.SizeOf(typeof(DEVMODE));
            for (int i = 0; EnumDisplaySettings(null, i, ref one); i++)
                if (!all.Contains(one.width + "x" + one.height)) all.Add(one.width + "x" + one.height);
            EnumDisplaySettings(null, -1, ref one);
            return one.width + "x" + one.height + " of " + string.Join(" ", all);
        }

        private static bool isResized;

        private static string Resize(uint width, uint height)
        {
            isResized = true;
            DEVMODE mode = new DEVMODE();
            mode.size = (ushort)Marshal.SizeOf(typeof(DEVMODE));
            EnumDisplaySettings(null, -1, ref mode);
            mode.width = width;
            mode.height = height;
            mode.fields = 0x80000 | 0x100000;
            return "result " + ChangeDisplaySettings(ref mode, 0);
        }
    }
}
