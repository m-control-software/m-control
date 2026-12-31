// TRIAL of B-108. Deleted after the owner has chosen a way: nothing here is the product.
//
// A window without a border that covers one monitor, shows one page in WebView2, and is told
// never to become the active window. The question of the trial: do the letters still reach
// the window that you type in, after a tap on this one?
//
// C# 5 only, so that both Add-Type of Windows PowerShell 5.1 and the csc.exe of .NET Framework
// 4.8 compile it. It was written on Linux and has never been compiled: an error of the compiler
// is a result of the trial too. Please paste it.
//
// It opens no port, starts no program and changes no setting. It writes its log, and WebView2
// writes its profile, into the folder of the trial. It never logs the code that signs the page in.

using System;
using System.Drawing;
using System.IO;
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
        /// <summary>Also answer "do not activate" to a finger, not only to the mouse. For a second try.</summary>
        public bool Pointer;
        /// <summary>The window closes itself after so many minutes, whatever happens.</summary>
        public int Minutes = 10;
    }

    public sealed class TrialForm : Form
    {
        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_NOACTIVATE = 0x08000000;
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

        public TrialForm(TrialOptions options)
        {
            this.options = options;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = Color.Black;
            everyFiveSeconds.Interval = 5000;
            everyFiveSeconds.Tick += delegate { Place("timer"); CloseWhenLate(); };
            everyQuarterSecond.Interval = 250;
            everyQuarterSecond.Tick += delegate { WatchForeground(); };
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
                made.ExStyle |= WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                return made;
            }
        }

        protected override void WndProc(ref Message m)
        {
            // WebView2 draws in a child window of another process. Windows asks that child first,
            // and it passes the question up to this window. This is the answer.
            if (m.Msg == WM_MOUSEACTIVATE)
            {
                m.Result = (IntPtr)MA_NOACTIVATE;
                return;
            }
            if (m.Msg == WM_POINTERACTIVATE && options.Pointer)
            {
                m.Result = (IntPtr)PA_NOACTIVATE;
                return;
            }
            base.WndProc(ref m);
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
            Write("started. Handles a finger too: " + options.Pointer);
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
            if (found != 1 || target.Primary)
            {
                string reason = found == 0 ? "the monitor is not attached"
                    : found > 1 ? "more than one monitor has this id"
                    : "it is the primary monitor, and a trial does not cover that one";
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

        // The proof that does not depend on anybody's eyes: was this window ever the one with
        // the keyboard?
        private void WatchForeground()
        {
            bool has = IsHandleCreated && GetForegroundWindow() == Handle;
            if (has && !hadForeground)
            {
                timesForeground++;
                Write("THIS WINDOW HAS THE KEYBOARD NOW (time " + timesForeground + ")");
            }
            hadForeground = has;
        }

        private void CloseWhenLate()
        {
            if ((DateTime.Now - started).TotalMinutes < options.Minutes) return;
            Write("closing by itself after " + options.Minutes + " minutes");
            Close();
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
                string address = web.Source == null ? "?" : web.Source.GetLeftPart(UriPartial.Path);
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

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            everyFiveSeconds.Stop();
            everyQuarterSecond.Stop();
            Write("closed. This window had the keyboard " + timesForeground + " time(s).");
            base.OnFormClosed(e);
        }

        private void Write(string line)
        {
            try
            {
                System.IO.File.AppendAllText(options.Log,
                    DateTime.Now.ToString("HH:mm:ss.fff") + " " + line + Environment.NewLine);
            }
            catch (IOException)
            {
                // The script may be reading the log at this moment. One line less does no harm.
            }
        }
    }

    public static class TrialWindow
    {
        private static Thread thread;
        private static TrialForm form;

        /// <summary>Opens the window on a thread of its own and comes back at once.</summary>
        public static void Start(TrialOptions options)
        {
            if (thread != null && thread.IsAlive) throw new InvalidOperationException("The window of the trial is open already.");
            thread = new Thread(delegate()
            {
                try
                {
                    TrialNative.SeeRealPixels();
                    Application.EnableVisualStyles();
                    form = new TrialForm(options);
                    Application.Run(form);
                }
                catch (Exception fault)
                {
                    System.IO.File.AppendAllText(options.Log, "THE WINDOW FAILED: " + fault + Environment.NewLine);
                }
            });
            // WebView2 and Windows Forms need this kind of thread.
            thread.SetApartmentState(ApartmentState.STA);
            thread.IsBackground = false;
            thread.Start();
        }

        /// <summary>Closes the window and waits until it is gone.</summary>
        public static void Stop()
        {
            TrialForm open = form;
            if (open != null && open.IsHandleCreated && !open.IsDisposed)
            {
                try { open.BeginInvoke(new Action(open.Close)); }
                catch (InvalidOperationException) { /* It closed in this moment. */ }
            }
            if (thread != null) thread.Join(10000);
        }

        /// <summary>For the compiled program: TrialWindow.exe display file profile sdk log [pointer]</summary>
        [STAThread]
        public static int Main(string[] args)
        {
            if (args.Length < 5)
            {
                MessageBox.Show("TrialWindow.exe <display> <file> <profile> <sdk> <log> [pointer]. Trial-Window.ps1 starts it.");
                return 2;
            }
            TrialOptions options = new TrialOptions();
            options.Display = args[0];
            options.File = args[1];
            options.Profile = args[2];
            options.Sdk = args[3];
            options.Log = args[4];
            options.Pointer = args.Length > 5 && args[5] == "pointer";
            Start(options);
            thread.Join();
            return 0;
        }
    }
}
