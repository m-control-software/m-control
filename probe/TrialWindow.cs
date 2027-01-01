// TRIAL of B-108. Deleted after the owner has chosen a way: nothing here is the product.
//
// A window without a border that covers one monitor, shows one page in WebView2, and is told
// never to become the active window. The question of the trial: do the letters still reach
// the window that you type in, after a tap on this one?
//
// C# 5 only, so that both Add-Type of Windows PowerShell 5.1 and the csc.exe of .NET Framework
// 4.8 compile it. test/trials-b108.int.test.ts compiles it with both, against a stand-in for
// WebView2. No finger has touched it yet: that is the trial.
//
// It opens no port and changes no setting. As a program it can also start the demo hub (Main). It
// writes its log, and WebView2 writes its profile, into the folder of the trial. It never logs the
// code that signs the page in, and no folder of the user.

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace MControlTrial
{
    public sealed class TrialOptions
    {
        /// <summary>The model id of the monitor, such as CRXED00, or its name, such as \\.\DISPLAY2.</summary>
        public string Display = "CRXED00";
        /// <summary>The file of `mctl hub open --no-browser`. It works once, for a minute.</summary>
        public string File = "";
        /// <summary>Where WebView2 keeps what a browser keeps.</summary>
        public string Profile = "";
        /// <summary>The folder with WebView2Loader.dll.</summary>
        public string Sdk = "";
        public string Log = "";
        /// <summary>Answer "do not activate" only to the mouse, not to a finger. For a second try.</summary>
        public bool MouseOnly;
        /// <summary>The window closes itself after so many minutes, whatever happens.</summary>
        public int Minutes = 30;

        /// <summary>The window closes itself when this file is there. So a script can end it, and the log gets its last line.</summary>
        public string StopFile { get { return Log + ".stop"; } }
    }

    public sealed class TrialForm : Form
    {
        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr window, System.Text.StringBuilder name, int size);
        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
        private string Who(IntPtr window)
        {
            System.Text.StringBuilder name = new System.Text.StringBuilder(200);
            GetClassName(window, name, 200);
            uint process; GetWindowThreadProcessId(window, out process);
            return (window == Handle ? "THIS WINDOW " : "") + window + " " + name + " pid " + process;
        }
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_NOACTIVATE = 0x08000000;
        private const int WM_ACTIVATE = 0x0006;
        private const int WM_GETMINMAXINFO = 0x0024;
        private const int WM_MOUSEACTIVATE = 0x0021;
        private const int MA_NOACTIVATE = 3;
        private const int WM_POINTERACTIVATE = 0x024B;
        private const int PA_NOACTIVATE = 3;
        private const int WM_DISPLAYCHANGE = 0x007E;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private const uint SWP_NOSIZE = 0x0001, SWP_NOMOVE = 0x0002, SWP_NOACTIVATE = 0x0010;

        private readonly TrialOptions options;
        private readonly System.Windows.Forms.Timer everyFiveSeconds = new System.Windows.Forms.Timer();
        private readonly System.Windows.Forms.Timer everyQuarterSecond = new System.Windows.Forms.Timer();
        private readonly DateTime started = DateTime.Now;
        private readonly System.Windows.Forms.Timer startTimer = new System.Windows.Forms.Timer();
        private WebView2 web;
        private bool allowVisible;
        private string placedOn = "";
        private bool hadForeground;
        private int timesForeground;
        private int askedForMouse;
        private int askedForFinger;
        private bool finished; private IntPtr lastSeen;

        public TrialForm(TrialOptions options)
        {
            this.options = options;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
            everyFiveSeconds.Interval = 5000;
            everyFiveSeconds.Tick += delegate { Place("timer"); CloseWhenLate(); };
            everyQuarterSecond.Interval = 20;
            everyQuarterSecond.Tick += delegate { WatchForeground(); CloseWhenAsked(); };
            // The work starts when the message loop runs, also when the window is never shown.
            startTimer.Interval = 1;
            startTimer.Tick += delegate { StartOnce(); };
            startTimer.Start();
        }

        // Shown without becoming the active window.
        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        // Above other windows, in no taskbar and not in Alt+Tab, and not activated by a click.
        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams made = base.CreateParams;
                made.ExStyle |= WS_EX_TOPMOST | WS_EX_TOOLWINDOW; if (Environment.GetEnvironmentVariable("PROBE_STYLE") != "0") made.ExStyle |= WS_EX_NOACTIVATE;
                return made;
            }
        }

        protected override void WndProc(ref Message m)
        {
            // WebView2 draws in a child window of another process. Windows asks that child first,
            // and it passes the question up to this window. This is the answer.
            if (m.Msg == WM_MOUSEACTIVATE && Environment.GetEnvironmentVariable("PROBE_ANSWER") != "0")
            {
                askedForMouse++; Write("asked for the mouse; foreground is " + Who(GetForegroundWindow()));
                m.Result = (IntPtr)MA_NOACTIVATE;
                return;
            }
            if (m.Msg == WM_POINTERACTIVATE && Environment.GetEnvironmentVariable("PROBE_ANSWER") != "0")
            {
                askedForFinger++; Write("asked for a finger; foreground is " + Who(GetForegroundWindow()));
                if (!options.MouseOnly)
                {
                    m.Result = (IntPtr)PA_NOACTIVATE;
                    return;
                }
            }
            // The low half says whether the window becomes the active one. Counted here and not only
            // by the timer, which would miss a moment between two looks.
            if (m.Msg == WM_ACTIVATE) { Write("WM_ACTIVATE w=" + m.WParam + " l=" + m.LParam + "  foreground is " + Who(GetForegroundWindow())); }
            if (m.Msg == 0x0086) Write("WM_NCACTIVATE w=" + m.WParam + "  foreground is " + Who(GetForegroundWindow()));
            if (m.Msg == 0x001C) Write("WM_ACTIVATEAPP w=" + m.WParam);
            if (m.Msg == WM_ACTIVATE) NoteKeyboard((m.WParam.ToInt64() & 0xFFFF) != 0);
            base.WndProc(ref m);
            // Windows caps a window at about the size of the primary monitor, and that one can be
            // narrower than the Xeneon. The two numbers are ptMaxTrackSize of MINMAXINFO.
            if (m.Msg == WM_GETMINMAXINFO)
            {
                Marshal.WriteInt32(m.LParam, 32, 16000);
                Marshal.WriteInt32(m.LParam, 36, 16000);
            }
            if (m.Msg == WM_DISPLAYCHANGE) Place("WM_DISPLAYCHANGE");
        }

        // Application.Run wants to show the window at once. It is shown only on its monitor.
        protected override void SetVisibleCore(bool value)
        {
            base.SetVisibleCore(value && allowVisible);
        }

        private void StartOnce()
        {
            startTimer.Stop();
            Write("started. Says no to a finger too: " + !options.MouseOnly);
            Place("start");
            everyFiveSeconds.Start();
            everyQuarterSecond.Start();
            StartPage();
        }

        // Puts the window on its monitor, or hides it when that monitor is not there. It never
        // goes to another monitor: that is the rule that the product must keep too.
        private void Place(string why)
        {
            Display target = null;
            int found = 0;
            foreach (Display one in TrialNative.Displays())
            {
                bool isIt = string.Equals(one.Name, options.Display, StringComparison.OrdinalIgnoreCase)
                    || (one.Model.Length > 0 && string.Equals(one.Model, options.Display, StringComparison.OrdinalIgnoreCase));
                if (!isIt) continue;
                found++;
                target = one;
            }
            if (found != 1)
            {
                string reason = found == 0 ? "the monitor is not attached"
                    : found > 1 ? "more than one monitor has this id"
                    : "?";
                if (placedOn != reason) Write("hidden (" + why + "): " + reason);
                placedOn = reason;
                allowVisible = false;
                if (Visible) Hide();
                return;
            }
            Rectangle wanted = new Rectangle(target.X, target.Y, target.Width, target.Height);
            allowVisible = true;
            if (Bounds != wanted) Bounds = wanted;
            if (!Visible) Show();
            SetWindowPos(Handle, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            string now = target.ToString() + "; the window is " + Bounds.Width + "x" + Bounds.Height
                + " at " + Bounds.X + "," + Bounds.Y;
            if (placedOn != now) Write("placed (" + why + "): " + now);
            placedOn = now;
        }

        // The proof that does not depend on anybody's eyes: did this window ever have the keyboard?
        private void WatchForeground()
        {
            if (GetForegroundWindow() != lastSeen) { lastSeen = GetForegroundWindow(); Write("timer: foreground is now " + Who(lastSeen)); }
            NoteKeyboard(IsHandleCreated && GetForegroundWindow() == Handle);
        }

        private void NoteKeyboard(bool has)
        {
            if (has && !hadForeground)
            {
                timesForeground++;
                Write("THIS WINDOW HAS THE KEYBOARD NOW (time " + timesForeground + ")");
            }
            hadForeground = has;
        }

        private void CloseWhenAsked()
        {
            if (File.Exists(options.StopFile)) Finish("closed by the script");
        }

        private void CloseWhenLate()
        {
            if ((DateTime.Now - started).TotalMinutes >= options.Minutes) Finish("closed by itself after " + options.Minutes + " minutes");
        }

        private void Finish(string why)
        {
            if (finished) return;
            finished = true;
            everyFiveSeconds.Stop();
            everyQuarterSecond.Stop();
            Write("Windows asked " + askedForMouse + " time(s) for the mouse and " + askedForFinger
                + " time(s) for a finger whether to activate this window.");
            Write(why + ". This window had the keyboard " + timesForeground + " time(s).");
            Close();
            // A window that was never shown has nothing that Close could end.
            Application.ExitThread();
        }

        private async void StartPage()
        {
            try
            {
                if (options.Sdk.Length > 0) CoreWebView2Environment.SetLoaderDllFolderPath(options.Sdk);
                Write("WebView2 Runtime " + CoreWebView2Environment.GetAvailableBrowserVersionString(null));
                web = new WebView2();
                web.Dock = DockStyle.Fill;
                web.DefaultBackgroundColor = Color.Black;
                web.TabStop = false;
                Controls.Add(web);
                CoreWebView2Environment environment =
                    await CoreWebView2Environment.CreateAsync(null, options.Profile, null);
                await web.EnsureCoreWebView2Async(environment);
                web.GotFocus += delegate { Write("WebView2 GotFocus; foreground is " + Who(GetForegroundWindow())); };
                web.LostFocus += delegate { Write("WebView2 LostFocus"); };
                web.CoreWebView2.DocumentTitleChanged += delegate { Write("page: " + web.CoreWebView2.DocumentTitle); };
                web.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs e)
                {
                    PageLoaded(e.IsSuccess);
                };
                web.CoreWebView2.Navigate(new Uri(options.File).AbsoluteUri);
            }
            catch (Exception fault)
            {
                Write("THE PAGE COULD NOT BE STARTED: " + fault);
            }
        }

        private async void PageLoaded(bool isSuccess)
        {
            try
            {
                // Without what follows '#': that is where the code is.
                string address = web.Source == null ? "?"
                    : web.Source.IsFile ? "the file that signs in" : web.Source.GetLeftPart(UriPartial.Path);
                Write("loaded " + address + ", success: " + isSuccess);
                string size = await web.ExecuteScriptAsync(
                    "innerWidth + 'x' + innerHeight + ' css px, device pixel ratio ' + devicePixelRatio");
                Write("the page sees " + size);
            }
            catch (Exception fault)
            {
                Write("the size of the page could not be read: " + fault.Message);
            }
        }

        private void Write(string line)
        {
            TrialWindow.Write(options.Log, line);
        }
    }

    public static class TrialWindow
    {
        [DllImport("user32.dll")]
        private static extern bool SetProcessDpiAwarenessContext(IntPtr context);

        private static readonly IntPtr PER_MONITOR_AWARE_V2 = new IntPtr(-4);
        private static Thread thread;

        /// <summary>Opens the window on a thread of its own and comes back at once.</summary>
        public static void Start(TrialOptions options)
        {
            if (thread != null && thread.IsAlive) throw new InvalidOperationException("The window of the trial is open already.");
            // When PowerShell compiles this, the DLLs of WebView2 are loaded but not found again from
            // code that was compiled in memory, and PowerShell helps only on its own thread.
            AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs wanted)
            {
                foreach (Assembly one in AppDomain.CurrentDomain.GetAssemblies())
                {
                    if (one.FullName == wanted.Name) return one;
                }
                return null;
            };
            thread = new Thread(delegate()
            {
                try
                {
                    TrialNative.SeeRealPixels();
                    Application.EnableVisualStyles();
                    Application.Run(new TrialForm(options));
                }
                catch (Exception fault)
                {
                    Write(options.Log, "THE WINDOW FAILED: " + fault);
                }
            });
            // WebView2 and Windows Forms need this kind of thread.
            thread.SetApartmentState(ApartmentState.STA);
            // When the script dies, the window goes with it.
            thread.IsBackground = true;
            thread.Start();
        }

        /// <summary>Waits until the window is gone. The file StopFile asks it to go.</summary>
        public static bool WaitForEnd(int milliseconds)
        {
            return thread == null || thread.Join(milliseconds);
        }

        /// <summary>One line in the log, without the folder of the user: people paste the log.</summary>
        public static void Write(string log, string line)
        {
            string home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            if (home.Length > 0) line = line.Replace(home, "%USERPROFILE%");
            try
            {
                System.IO.File.AppendAllText(log, DateTime.Now.ToString("HH:mm:ss.fff") + " " + line + Environment.NewLine);
            }
            catch (IOException)
            {
                // The script may be reading the log at this moment. One line less does no harm.
            }
        }

        // What the advised way would do at logon: a program without a console starts Node, and Node gets
        // no console window either. It waits for `mctl hub start`, which ends when the hub answers.
        private static int StartHub(string node, string mctl, string log)
        {
            ProcessStartInfo how = new ProcessStartInfo(node, "\"" + mctl + "\" hub start --demo=twenty");
            how.UseShellExecute = false;
            how.CreateNoWindow = true;
            using (Process started = Process.Start(how))
            {
                if (!started.WaitForExit(60000))
                {
                    Write(log, "'mctl hub start' did not end within 60 seconds");
                    return 1;
                }
                Write(log, "'mctl hub start' ended with " + started.ExitCode);
                return started.ExitCode;
            }
        }

        /// <summary>
        /// For the compiled program: TrialWindow.exe hub node mctl log
        /// or TrialWindow.exe window display file profile sdk log [mouse-only]
        /// </summary>
        [STAThread]
        public static int Main(string[] args)
        {
            if (args.Length == 4 && args[0] == "hub") return StartHub(args[1], args[2], args[3]);
            if (args.Length < 6 || args[0] != "window")
            {
                MessageBox.Show("Trial-Window.ps1 starts this program. It does nothing by itself.");
                return 2;
            }
            // Before the first window: the whole program, and so WebView2 too, sees real pixels.
            SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2);
            TrialOptions options = new TrialOptions();
            options.Display = args[1];
            options.File = args[2];
            options.Profile = args[3];
            options.Sdk = args[4];
            options.Log = args[5];
            options.MouseOnly = args.Length > 6 && args[6] == "mouse-only";
            Start(options);
            thread.Join();
            return 0;
        }
    }
}
