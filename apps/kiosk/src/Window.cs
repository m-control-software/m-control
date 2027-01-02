// The window: on its screen and on no other, never with the keyboard, and with the page of the hub in it.

using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using Timer = System.Windows.Forms.Timer;

namespace MControl.Kiosk
{
    public sealed class Window : Form
    {
        private const int WS_EX_TOPMOST = 0x00000008;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int WS_EX_NOACTIVATE = 0x08000000;
        private const int WM_MOUSEACTIVATE = 0x0021;
        private const int WM_GETMINMAXINFO = 0x0024;
        private const int WM_DISPLAYCHANGE = 0x007E;
        private const int WM_POWERBROADCAST = 0x0218;
        private const int WM_POINTERACTIVATE = 0x024B;
        private const int WM_WTSSESSION_CHANGE = 0x02B1;
        private const int WM_DPICHANGED = 0x02E0;
        private const int MA_NOACTIVATE = 3;
        private const int PA_NOACTIVATE = 3;

        private const int PlaceEveryMs = 3000;
        private const int KeyboardEveryMs = 250;
        private const int LookAtHubEveryMs = 5000;
        /// <summary>How long a page may take to come. Then the way is asked for again.</summary>
        private const int PageMs = 15000;
        private const int EngineAgainMs = 60000;
        /// <summary>An engine that ends sooner than this is no accident, and is not started again at once.</summary>
        private const int EngineSteadyMs = 10000;

        private Wish wish;
        private readonly Mctl mctl;
        private readonly Func<bool> isHubComing;
        private readonly string folder;
        private readonly Log log;
        private readonly Keyboard keyboard = new Keyboard();
        private readonly Timer placing = new Timer();
        private readonly Timer looking = new Timer();
        private readonly Timer watching = new Timer();
        private readonly Native.WinEventProc onForeground;
        private readonly IntPtr foregroundHook;
        /// <summary>The window that had the keyboard at the last look.</summary>
        private IntPtr lastForeground = new IntPtr(-1);

        private bool mayShow;
        private string placedAs = "";
        private bool isEnding;

        private WebView2 web;
        private bool isPageStarting;
        private uint engine;
        /// <summary>The way that the page goes now. Nothing but it and its hub may be shown.</summary>
        private Way way;
        private bool isOwnPageComing;
        /// <summary>The engine that runs now has the own page. Another engine, or another page, does not.</summary>
        private bool isOwnPageShown;
        private bool isDashboard;
        private bool isHubSilent;
        private string mark;
        private int failures;
        private string lastWhyNot;
        private string ownPageFor;
        private bool isDeviceKnown;
        private int looksForDevice;
        private DateTime engineStarted;
        private DateTime engineNotBefore = DateTime.MinValue;
        private readonly int ownProcess = Process.GetCurrentProcess().Id;

        /// <param name="isHubComing">Whether a hub is being started, so that it is too early to say that none runs.</param>
        public Window(Wish wish, Mctl mctl, Func<bool> isHubComing, string folder, Log log)
        {
            this.wish = wish;
            this.mctl = mctl;
            this.isHubComing = isHubComing;
            this.folder = folder;
            this.log = log;
            // Nobody sees it. Not the title of the page: a window of WebView2 has that one.
            Text = "m-control window";
            FormBorderStyle = FormBorderStyle.None;
            AutoScaleMode = AutoScaleMode.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            BackColor = ColorTranslator.FromHtml(OwnPage.Ground);

            // Windows tells only a window of changes, also one that is not shown.
            CreateHandle();
            Native.WTSRegisterSessionNotification(Handle, 0);
            onForeground = delegate { NoteForeground(); };
            foregroundHook = Native.SetWinEventHook(Native.EVENT_SYSTEM_FOREGROUND, Native.EVENT_SYSTEM_FOREGROUND,
                IntPtr.Zero, onForeground, 0, 0, 0);
            NoteForeground();
            // Also on a timer: Windows tells of a window only when it thinks that this is news. At rest this is one question to
            // Windows: who it is, is asked only after a change.
            watching.Interval = KeyboardEveryMs;
            watching.Tick += delegate { NoteForeground(); };
            watching.Start();

            placing.Interval = PlaceEveryMs;
            placing.Tick += delegate { Place("timer"); };
            looking.Tick += delegate { LookAtHub(); };
            // The work begins when the loop of messages runs: before it, Application.Run would show the window.
            Timer first = new Timer();
            first.Interval = 1;
            first.Tick += delegate { first.Dispose(); placing.Start(); Place("start"); };
            first.Start();
        }

        // ----- The keyboard stays where it is -----

        // This style is what keeps it. In the trial of CI, 408 of 408 letters reached the other window with it alone, and
        // 78 of 443 with the two answers below alone. Both are kept: Microsoft names a gap of the style.
        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams made = base.CreateParams;
                made.ExStyle |= WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
                return made;
            }
        }

        protected override bool ShowWithoutActivation
        {
            get { return true; }
        }

        // Windows is asked, and what it has just told does not count: at the first tap it tells that this window is in the
        // foreground, as it sends WM_ACTIVATE, while the other window goes on having the keyboard. Seen in CI, letter by letter.
        private void NoteForeground()
        {
            IntPtr window = Native.GetForegroundWindow();
            if (window == lastForeground) return;
            lastForeground = window;
            uint process = window == IntPtr.Zero ? 0 : Native.ProcessOf(window);
            // A list or a box of the page is a window of WebView2, and has the keyboard in the name of this one.
            bool isOurs = process != 0 && (process == ownProcess || process == engine);
            string line = keyboard.Went(window, process == 0 ? "nobody" : Native.NameOf(process), isOurs, DateTime.Now);
            if (line == null) return;
            log.Write(line);
            // It should never come to this. When it does, the window that had it gets it back at once.
            if (isOurs && keyboard.Before != IntPtr.Zero)
                log.Write("given back: " + Native.SetForegroundWindow(keyboard.Before));
        }

        protected override void WndProc(ref Message m)
        {
            // WebView2 draws in a child window of another process. Windows asks that one first, and the question comes up to here.
            if (m.Msg == WM_MOUSEACTIVATE)
            {
                m.Result = (IntPtr)MA_NOACTIVATE;
                return;
            }
            if (m.Msg == WM_POINTERACTIVATE)
            {
                m.Result = (IntPtr)PA_NOACTIVATE;
                return;
            }
            base.WndProc(ref m);
            switch (m.Msg)
            {
                case WM_GETMINMAXINFO:
                    // Windows caps a window at about the size of the primary screen, and that one can be narrower
                    // than this one. The two numbers are ptMaxTrackSize of MINMAXINFO.
                    Marshal.WriteInt32(m.LParam, 32, 16000);
                    Marshal.WriteInt32(m.LParam, 36, 16000);
                    break;
                case WM_DISPLAYCHANGE: Place("the screens changed"); break;
                case WM_DPICHANGED: Place("the scaling changed"); break;
                case WM_POWERBROADCAST: Place("the power changed"); break;
                case WM_WTSSESSION_CHANGE: Place("locked or unlocked"); break;
            }
        }

        // ----- On its screen and on no other -----

        // Application.Run wants to show the window at once.
        protected override void SetVisibleCore(bool value)
        {
            base.SetVisibleCore(value && mayShow);
        }

        /// <summary>The config can name another screen by now.</summary>
        public void Cover(Wish now)
        {
            wish = now;
            Place("started once more");
        }

        // Also on a timer: Windows tells of a change before the screen is ready, or not at all.
        private void Place(string why)
        {
            // Only once the constructor is done, and not any more at the end.
            if (!placing.Enabled || isEnding) return;
            ScreenChoice choice = ScreenChoice.Choose(Native.Screens(), wish);
            string now;
            if (choice.Screen == null)
            {
                mayShow = false;
                if (Visible) Hide();
                now = "no window: " + choice.WhyNot;
            }
            else
            {
                Screen on = choice.Screen;
                Rectangle wanted = new Rectangle(on.X, on.Y, on.Width, on.Height);
                mayShow = true;
                if (Bounds != wanted) Bounds = wanted;
                if (!Visible) Show();
                Native.PutOnTop(Handle);
                now = "on " + on + "; the window is " + Bounds.Width + "x" + Bounds.Height + " at " + Bounds.X + "," + Bounds.Y;
                StartPage();
            }
            if (now != placedAs) log.Write(now + " (" + why + ")");
            placedAs = now;
        }

        // ----- The page -----

        // Only once there is a screen for it: an engine that nobody sees takes some hundred MB.
        private async void StartPage()
        {
            if (web != null || isPageStarting || isEnding || DateTime.UtcNow < engineNotBefore) return;
            isPageStarting = true;
            engineStarted = DateTime.UtcNow;
            try
            {
                WebView2 made = new WebView2();
                made.Dock = DockStyle.Fill;
                made.DefaultBackgroundColor = BackColor;
                made.TabStop = false;
                made.AllowExternalDrop = false;
                Controls.Add(made);
                web = made;
                CoreWebView2EnvironmentOptions how = new CoreWebView2EnvironmentOptions();
#if SMOKE
                // Only in the program of scripts/smoke-kiosk.mjs, which looks into the page. WebView2 has a variable of its own
                // for this, and ignores it in a program of an administrator, as everything is in CI.
                how.AdditionalBrowserArguments = Environment.GetEnvironmentVariable("SMOKE_BROWSER_ARGUMENTS");
#endif
                CoreWebView2Environment environment =
                    await CoreWebView2Environment.CreateAsync(null, Path.Combine(folder, "profile"), how);
                await made.EnsureCoreWebView2Async(environment);
                engine = made.CoreWebView2.BrowserProcessId;
                // A window of it counts as this one from now on.
                lastForeground = new IntPtr(-1);
                log.Write("WebView2 " + environment.BrowserVersionString);
                BeNoBrowser(made.CoreWebView2);
                await made.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(Corner.Script);
                Say(null);
                LookAtHub();
            }
            catch (Exception fault)
            {
                log.Fault("WebView2 DID NOT START", fault);
                DropPage();
                Say(fault is WebView2RuntimeNotFoundException
                    ? "The WebView2 Runtime of Microsoft is missing on this computer."
                    : "WebView2 did not start. The log of this window says why.");
                // An update of WebView2 can be what was in the way, so it is tried again, and not every few seconds.
                engineNotBefore = DateTime.UtcNow.AddMilliseconds(EngineAgainMs);
            }
            finally
            {
                isPageStarting = false;
            }
        }

        // No menus, no keys, no other windows, no other addresses. A finger on the glass is all there is.
        private void BeNoBrowser(CoreWebView2 core)
        {
            CoreWebView2Settings settings = core.Settings;
            settings.AreBrowserAcceleratorKeysEnabled = false;
            settings.AreDefaultContextMenusEnabled = false;
            settings.AreDefaultScriptDialogsEnabled = false;
            settings.AreDevToolsEnabled = false;
            settings.AreHostObjectsAllowed = false;
            settings.IsBuiltInErrorPageEnabled = false;
            settings.IsGeneralAutofillEnabled = false;
            settings.IsPasswordAutosaveEnabled = false;
            settings.IsPinchZoomEnabled = false;
            settings.IsStatusBarEnabled = false;
            settings.IsSwipeNavigationEnabled = false;
            // For one word, that somebody holds the corner. All it can do is to ask whether to close the window.
            settings.IsWebMessageEnabled = true;
            settings.IsZoomControlEnabled = false;
            core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e)
            {
                bool isOwn = isOwnPageComing && (e.Uri.StartsWith("data:text/html", StringComparison.Ordinal) || e.Uri == "about:blank");
                isOwnPageComing = false;
                if (isOwn || (way != null && (Addresses.IsFile(e.Uri, way.File) || Addresses.IsOfHub(e.Uri, way.Hub)))) return;
                e.Cancel = true;
                log.Write("the page asked for another address, and stays where it is");
            };
            core.FrameNavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) { e.Cancel = true; };
            core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e)
            {
                e.Handled = true;
                log.Write("the page asked for another window, and gets none");
            };
            core.DownloadStarting += delegate(object sender, CoreWebView2DownloadStartingEventArgs e) { e.Cancel = true; };
            core.LaunchingExternalUriScheme += delegate(object sender, CoreWebView2LaunchingExternalUriSchemeEventArgs e) { e.Cancel = true; };
            core.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e) { e.State = CoreWebView2PermissionState.Deny; };
            core.NavigationCompleted += delegate(object sender, CoreWebView2NavigationCompletedEventArgs e) { PageCame(e); };
            core.WebMessageReceived += delegate(object sender, CoreWebView2WebMessageReceivedEventArgs e)
            {
                if (e.WebMessageAsJson == "\"" + Corner.Word + "\"") AskToClose();
            };
            core.ProcessFailed += delegate(object sender, CoreWebView2ProcessFailedEventArgs e) { EngineFailed(e.ProcessFailedKind); };
        }

        private void PageCame(CoreWebView2NavigationCompletedEventArgs e)
        {
            if (web == null || way == null || !Addresses.IsOfHub(web.CoreWebView2.Source, way.Hub)) return;
            // Another one has taken its place, and has its own end.
            if (e.WebErrorStatus == CoreWebView2WebErrorStatus.OperationCanceled) return;
            if (!e.IsSuccess)
            {
                // It was there a moment ago, when `mctl` asked it.
                ShowOwnPage("the page did not come: " + e.WebErrorStatus);
                return;
            }
            // A place inside of the page, such as the settings.
            if (isDashboard) return;
            isDashboard = true;
            isHubSilent = false;
            failures = 0;
            lastWhyNot = null;
            log.Write("the dashboard is shown, from " + way.Hub);
            LookAgainIn(1000);
        }

        private void EngineFailed(CoreWebView2ProcessFailedKind kind)
        {
            log.Write("a process of WebView2 ended: " + kind);
            switch (kind)
            {
                case CoreWebView2ProcessFailedKind.BrowserProcessExited:
                    // All of it is gone. The timer of the placing starts another one. Not in here: it is being called from that one.
                    if ((DateTime.UtcNow - engineStarted).TotalMilliseconds < EngineSteadyMs)
                        engineNotBefore = DateTime.UtcNow.AddMilliseconds(EngineAgainMs);
                    BeginInvoke(new Action(DropPage));
                    break;
                case CoreWebView2ProcessFailedKind.RenderProcessExited:
                case CoreWebView2ProcessFailedKind.RenderProcessUnresponsive:
                    isDashboard = false;
                    isOwnPageShown = false;
                    LookAgainIn(Pauses.After(1));
                    break;
                // WebView2 starts the others again by itself.
            }
        }

        private void DropPage()
        {
            looking.Stop();
            isDashboard = false;
            isOwnPageShown = false;
            engine = 0;
            WebView2 gone = web;
            web = null;
            if (gone == null) return;
            Controls.Remove(gone);
            gone.Dispose();
        }

        // ----- The hub -----

        private void LookAgainIn(int ms)
        {
            looking.Stop();
            if (isEnding) return;
            looking.Interval = ms;
            looking.Start();
        }

        // One look at a time: the timer runs again only when this one is over.
        private async void LookAtHub()
        {
            looking.Stop();
            try
            {
                if (isDashboard) await FollowHub();
                else await GoToDashboard();
            }
            catch (Exception fault)
            {
                log.Fault("the hub could not be looked at", fault);
                LookAgainIn(LookAtHubEveryMs);
            }
        }

        /// <summary>
        /// The dashboard is shown. It says by itself when its hub is silent, keeps the last board, and goes on by itself. So it
        /// stays. A hub that is back is another one: it may have a newer page, or may have forgotten this window.
        /// </summary>
        private async Task FollowHub()
        {
            await FindDevice();
            string now = await Hub.PageMark(way.Hub);
            if (isEnding || web == null) return;
            if (now == null)
            {
                if (!isHubSilent) log.Write("the hub does not answer, and the dashboard says so");
                isHubSilent = true;
            }
            else if (isHubSilent || (mark != null && mark != now))
            {
                string before = lastWhyNot;
                if (await Navigate())
                {
                    log.Write(isHubSilent ? "the hub answers again" : "the hub has another page");
                    mark = now;
                    return;
                }
                if (lastWhyNot != before) log.Write("the dashboard is not loaded again yet: " + lastWhyNot);
            }
            else mark = now;
            LookAgainIn(LookAtHubEveryMs);
        }

        private async Task GoToDashboard()
        {
            mark = null;
            if (isHubComing())
            {
                LookAgainIn(500);
                return;
            }
            if (!await Navigate() && !isEnding && web != null) ShowOwnPage(lastWhyNot);
        }

        /// <summary>Asks `mctl` for the way, and goes it. False: there is none, and the page stays as it is.</summary>
        private async Task<bool> Navigate()
        {
            Way found = await Hub.Open(mctl);
            if (isEnding || web == null) return false;
            if (found.WhyNot != null)
            {
                lastWhyNot = found.WhyNot;
                return false;
            }
            way = found;
            isDashboard = false;
            isOwnPageShown = false;
            isDeviceKnown = false;
            looksForDevice = 0;
            LookAgainIn(PageMs);
            web.CoreWebView2.Navigate(new Uri(found.File).AbsoluteUri);
            return true;
        }

        private void ShowOwnPage(string why)
        {
            bool isNew = !isOwnPageShown;
            isDashboard = false;
            failures++;
            if (isNew)
            {
                isOwnPageShown = true;
                isOwnPageComing = true;
                web.CoreWebView2.NavigateToString(OwnPage.Html);
            }
            if (isNew || why != ownPageFor) log.Write("own page, because there is no dashboard: " + why);
            ownPageFor = why;
            LookAgainIn(Pauses.After(failures));
        }

        /// <summary>
        /// For the log: which device of the hub this window is, so that somebody can find it in `mctl hub devices`. The script
        /// gives the id alone, never the credential that is beside it.
        /// </summary>
        private async Task FindDevice()
        {
            if (isDeviceKnown) return;
            string answer = await web.CoreWebView2.ExecuteScriptAsync(
                "(() => { try { return String(JSON.parse(localStorage.getItem('m-control.credential')).device) } catch { return '' } })()");
            Match id = Regex.Match(answer, "^\"([0-9a-f]{8})-[0-9a-f-]+\"$");
            if (!id.Success)
            {
                if (++looksForDevice == 3) log.Write("THE DASHBOARD IS NOT SIGNED IN. It says why");
                return;
            }
            isDeviceKnown = true;
            log.Write("signed in as the device " + id.Groups[1].Value);
        }

        // ----- Closed from the screen -----

        private const int AskMs = 10000;
        private Panel question;

        /// <summary>
        /// The window has no title bar and can lie over everything that there is. So a finger or the mouse that stays in its
        /// corner gets this question, over the page. Two labels and no buttons: a button takes the keyboard.
        /// </summary>
        private void AskToClose()
        {
            if (question != null || isEnding) return;
            log.Write("somebody holds the corner, and is asked whether to close the window");
            int height = 72 * DeviceDpi / 96, part = ClientSize.Width / 4;
            question = new Panel();
            question.BackColor = ColorTranslator.FromHtml(OwnPage.Ink);
            question.Bounds = new Rectangle(0, 0, ClientSize.Width, height);
            Answer("Close this window?", new Rectangle(0, 0, 2 * part, height), null);
            Answer("Close", new Rectangle(2 * part, 0, part, height), delegate
            {
                EndQuestion("closed on its screen");
                Close();
            });
            // In the corner, where the finger is.
            Answer("Keep it", new Rectangle(3 * part, 0, ClientSize.Width - 3 * part, height), delegate { EndQuestion("the window stays"); });
            Controls.Add(question);
            question.BringToFront();
            Timer over = new Timer();
            over.Interval = AskMs;
            over.Tick += delegate { EndQuestion("nobody has answered, so the window stays"); };
            question.Disposed += delegate { over.Dispose(); };
            over.Start();
        }

        private void Answer(string text, Rectangle where, EventHandler does)
        {
            Label label = new Label();
            label.Text = text;
            label.Bounds = where;
            label.TextAlign = ContentAlignment.MiddleCenter;
            label.Font = new Font("Segoe UI", 16, does == null ? FontStyle.Regular : FontStyle.Bold);
            label.ForeColor = ColorTranslator.FromHtml(OwnPage.Ground);
            if (does != null) label.Click += does;
            question.Controls.Add(label);
        }

        private void EndQuestion(string answer)
        {
            if (question == null) return;
            log.Write(answer);
            Panel gone = question;
            question = null;
            // Not in the click of a label that is a part of it.
            BeginInvoke(new Action(gone.Dispose));
        }

        // ----- The end -----

        protected override void OnFormClosed(FormClosedEventArgs e)
        {
            isEnding = true;
            placing.Stop();
            looking.Stop();
            watching.Stop();
            Native.UnhookWinEvent(foregroundHook);
            log.Write("the window ended. It had the keyboard " + keyboard.Times + " time(s)");
            base.OnFormClosed(e);
        }

        /// <summary>A sentence in the window itself, for when there is no page that could say it. null: nothing.</summary>
        private void Say(string sentence)
        {
            Label label = Controls["sentence"] as Label;
            if (sentence == null)
            {
                if (label != null) label.Dispose();
                return;
            }
            if (label == null)
            {
                label = new Label();
                label.Name = "sentence";
                label.Dock = DockStyle.Fill;
                label.TextAlign = ContentAlignment.MiddleCenter;
                label.Font = new Font("Segoe UI", 20);
                label.ForeColor = ColorTranslator.FromHtml(OwnPage.Ink);
                // There is no page here that could see a finger in the corner.
                label.Click += delegate { AskToClose(); };
                Controls.Add(label);
            }
            label.Text = sentence;
        }
    }
}
