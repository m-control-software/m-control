// What the window decides without asking Windows or the hub. The tests are in ../test/RulesTests.cs.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.Text.RegularExpressions;

namespace MControl.Kiosk
{
    /// <summary>A mistake on the command line. Its message says what to do.</summary>
    public sealed class UsageException : Exception
    {
        public UsageException(string message) : base(message) { }
    }

    /// <summary>What the program was started with.</summary>
    public sealed class Options
    {
        public const string Usage =
            "m-control-window.exe                     Look after the installed hub, and show the window on the screen that the config names\n"
            + "m-control-window.exe --screen=<screen>   The same, on this screen: the id of its model, or its name\n"
            + "m-control-window.exe --check             List the screens, show no window, and say which screen it takes\n"
            + "m-control-window.exe --stop              End the one that runs from this folder. The hub goes on\n"
            + "With --node=<node.exe> --mctl=<index.js of mctl> it only shows a window, for the hub of a checkout";

        /// <summary>Both are "" in an installed one, which knows where they are.</summary>
        public string Node = "", Mctl = "";
        /// <summary>The id of a model or the name of a screen. null: the user has named none here.</summary>
        public string Screen;
        public bool Check, Stop;
        /// <summary>The installer starts it again after it was replaced. Then no hub is started when none runs.</summary>
        public bool AfterSwitch;
        public bool IsOfCheckout { get { return Mctl != ""; } }

        public static Options Parse(string[] args)
        {
            Options made = new Options();
            foreach (string one in args)
            {
                if (one == "--check") made.Check = true;
                else if (one == "--stop") made.Stop = true;
                else if (one == "--after-switch") made.AfterSwitch = true;
                else if (one.StartsWith("--node=", StringComparison.Ordinal)) made.Node = ValueOf(one);
                else if (one.StartsWith("--mctl=", StringComparison.Ordinal)) made.Mctl = ValueOf(one);
                else if (one.StartsWith("--screen=", StringComparison.Ordinal)) made.Screen = ValueOf(one);
                // So `--demo` is refused too: this program never starts or shows made-up sessions.
                else throw new UsageException("This option is not known.\n" + Usage);
            }
            if ((made.Node == "") != (made.Mctl == ""))
                throw new UsageException("--node and --mctl go together.\n" + Usage);
            return made;
        }

        private static string ValueOf(string option)
        {
            string value = option.Substring(option.IndexOf('=') + 1);
            if (value == "") throw new UsageException("An option has no value.\n" + Usage);
            return value;
        }
    }

    /// <summary>Where the page of the window may go: to the hub, and nowhere else.</summary>
    public static class Addresses
    {
        private static readonly Regex InFile = new Regex(@"url=(http://127\.0\.0\.1:\d{1,5})/#");

        /// <summary>The hub that the file of `mctl hub open` leads to, such as http://127.0.0.1:29640. null: none.</summary>
        public static string HubIn(string file)
        {
            Match found = InFile.Match(file);
            return found.Success ? found.Groups[1].Value : null;
        }

        /// <summary>Whether an address belongs to this hub. The whole origin has to be the same.</summary>
        public static bool IsOfHub(string address, string hub)
        {
            Uri to, own;
            return hub != null
                && Uri.TryCreate(address, UriKind.Absolute, out to)
                && Uri.TryCreate(hub, UriKind.Absolute, out own)
                && to.UserInfo == ""
                && to.Scheme == own.Scheme && to.Host == own.Host && to.Port == own.Port;
        }

        /// <summary>Whether an address is this file, however it is written.</summary>
        public static bool IsFile(string address, string file)
        {
            Uri to;
            return file != null
                && Uri.TryCreate(address, UriKind.Absolute, out to)
                && to.IsFile
                && string.Equals(to.LocalPath, new Uri(file).LocalPath, StringComparison.OrdinalIgnoreCase);
        }
    }

    /// <summary>What may be in the log: people paste it. So no path and no name of a user.</summary>
    public static class Clean
    {
        // To the end of the quotes or of the line: a folder can have a space in its name.
        private static readonly Regex Quoted = new Regex("(['\"])(?:file:///)?(?:[A-Za-z]:[\\\\/]|\\\\\\\\).*?\\1");
        private static readonly Regex Path = new Regex("(?:file:///)?(?:\\b[A-Za-z]:[\\\\/]|\\\\\\\\(?!\\.\\\\DISPLAY))[^\\r\\n]*");
        private static readonly Regex Code = new Regex("#code=\\S*");

        public static string Line(string text, string user)
        {
            text = Code.Replace(text, "#code=<code>");
            text = Quoted.Replace(text, "<path>");
            text = Path.Replace(text, "<path>");
            if (!string.IsNullOrEmpty(user))
                text = Regex.Replace(text, @"\b" + Regex.Escape(user) + @"\b", "<user>", RegexOptions.IgnoreCase);
            return text.Replace("\r", "").Replace("\n", " ");
        }

        /// <summary>The first line of what a program said.</summary>
        public static string FirstLine(string text)
        {
            foreach (string line in text.Split('\n'))
                if (line.Trim() != "") return line.Trim();
            return "it said nothing";
        }
    }

    /// <summary>
    /// Who has the keyboard: the window that GetForegroundWindow names. Not WM_ACTIVATE: that one also comes at the first
    /// tap, when this window becomes the active one of its own thread only, and the keyboard stays where it was.
    /// </summary>
    public sealed class Keyboard
    {
        private IntPtr before = IntPtr.Zero;
        private string beforeName = "nobody";
        private DateTime since;

        public bool IsHere { get; private set; }
        /// <summary>How often this window had it. The promise is: never.</summary>
        public int Times { get; private set; }
        /// <summary>The window to give it back to. Zero: none is known.</summary>
        public IntPtr Before { get { return before; } }

        /// <summary>A window came to the foreground. Gives the line for the log, or null.</summary>
        /// <param name="program">The name of its program, never a title: that can be the one of a session.</param>
        public string Went(IntPtr window, string program, bool isOurs, DateTime now)
        {
            if (window == IntPtr.Zero || isOurs == IsHere)
            {
                if (window != IntPtr.Zero && !isOurs) Remember(window, program);
                return null;
            }
            IsHere = isOurs;
            if (isOurs)
            {
                Times++;
                since = now;
                return "THIS WINDOW HAS THE KEYBOARD (time " + Times + "). Before it: " + beforeName;
            }
            Remember(window, program);
            return "the keyboard went to " + program + " after " + (long)(now - since).TotalMilliseconds + " ms";
        }

        private void Remember(IntPtr window, string program)
        {
            before = window;
            beforeName = program;
        }
    }

    /// <summary>
    /// How the window is closed from its screen: a finger or the mouse stays in the corner at the top on the right. WebView2 has
    /// the finger, so this script sees it and says one word to the window, which then asks. It changes nothing in the page.
    /// </summary>
    public static class Corner
    {
        public const string Word = "corner";
        /// <summary>In pixels of the page, and in milliseconds.</summary>
        public const int Size = 80, HoldMs = 1500;

        public static readonly string Script =
            "(() => { let timer, held = null; const stop = () => { clearTimeout(timer); held = null };"
            + "addEventListener('pointerdown', (e) => { stop(); if (e.clientX < innerWidth - " + Size + " || e.clientY > " + Size + ") return;"
            + "held = { id: e.pointerId, x: e.clientX, y: e.clientY };"
            + "timer = setTimeout(() => { stop(); chrome.webview.postMessage('" + Word + "') }, " + HoldMs + ") }, true);"
            // Only of this finger: Windows also moves the mouse behind a finger, and then from somewhere else.
            + "addEventListener('pointermove', (e) => { if (held?.id === e.pointerId && Math.hypot(e.clientX - held.x, e.clientY - held.y) > 20) stop() }, true);"
            + "for (const end of ['pointerup', 'pointercancel']) addEventListener(end, (e) => { if (held?.id === e.pointerId) stop() }, true);"
            // What a browser does with a finger that stays on a link would take the finger away.
            + "for (const other of ['contextmenu', 'dragstart']) addEventListener(other, (e) => { if (held) e.preventDefault() }, true) })()";
    }

    /// <summary>How long to wait before the next try to reach the hub, in milliseconds.</summary>
    public static class Pauses
    {
        // Each try starts a Node, so not every second. But the board is back within 15 seconds.
        private static readonly int[] All = { 2000, 3000, 5000, 5000, 10000 };

        public static int After(int failures)
        {
            return All[Math.Min(Math.Max(failures, 1), All.Length) - 1];
        }

        /// <summary>While it is not clear what is with the hub: from 15 seconds to 10 minutes.</summary>
        public static int Unclear(int times)
        {
            return Math.Min(15000 << Math.Min(times, 6), 600000);
        }
    }

    public enum HubIs { Running, Crashed, Stopped, Unclear }

    /// <summary>What `mctl hub status` says. Its words are those of apps/mctl/src/commands/hub.ts: test/kiosk.test.ts compares them.</summary>
    public sealed class HubState
    {
        public const string NoneRuns = "No hub runs.", Unclean = "did not stop cleanly", WasTold = "It was told to stop", ProcessIs = "Process:", StartedAt = "started at";

        public HubIs Is;
        /// <summary>Of a hub that runs.</summary>
        public int Process;
        /// <summary>When a hub that has crashed was started. Not known: as early as can be, so that every stop is after it.</summary>
        public DateTime Started = DateTime.MinValue;
        /// <summary>The first line of what was said, for a hub that is not clear.</summary>
        public string Said = "";

        public static HubState Of(Said said)
        {
            HubState made = new HubState();
            Match process = Regex.Match(said.Output, Regex.Escape(ProcessIs) + @"\s+(\d+)");
            if (said.Code == 0 && process.Success && int.TryParse(process.Groups[1].Value, out made.Process)) made.Is = HubIs.Running;
            else if (said.Code != 0 && said.Output.Contains(NoneRuns))
            {
                made.Is = said.Output.Contains(Unclean) && !said.Output.Contains(WasTold) ? HubIs.Crashed : HubIs.Stopped;
                Match started = Regex.Match(said.Output, StartedAt + @" (\S+) and " + Unclean);
                DateTime when;
                if (started.Success && DateTime.TryParse(started.Groups[1].Value, CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out when)) made.Started = when;
            }
            else
            {
                made.Is = HubIs.Unclear;
                made.Said = Clean.FirstLine(said.Errors.Trim() == "" ? said.Output : said.Errors);
            }
            return made;
        }
    }

    /// <summary>How a program ended, and what it said.</summary>
    public sealed class Said
    {
        public int Code;
        public string Output = "", Errors = "";
    }

    public enum Next { Watch, Start, Wait }

    /// <summary>
    /// When the hub is started. Once after the logon, whatever was before. Then only after a crash, three times at most, until
    /// somebody else starts one. Never after the user has stopped it.
    ///
    /// A stop is over when a hub is seen running after it. A hub can also crash before anybody has seen it. Only then the time of
    /// the stop is compared with the time at which that hub was started: a clock can be set back in between.
    /// </summary>
    public sealed class Care
    {
        public const int Most = 3;
        /// <summary>A stop by force writes its last word when the hub has ended.</summary>
        private const int SoonMs = 1000;
        private static readonly int[] PausesMs = { 0, 5000, 15000, 30000 };

        /// <summary>The last stop that does not count any more. At first the one from before this program: a hub should run after the logon.</summary>
        private DateTime stopOver;
        /// <summary>No hub has run yet, and one should.</summary>
        private bool isFirst;
        private bool wasFirst;
        private int again;
        /// <summary>The next hub that is seen running can be the one of this program.</summary>
        private bool isOwn;
        /// <summary>A hub that has crashed and was started later than this is one of somebody else, and the count begins anew.</summary>
        private DateTime known;
        /// <summary>Of the hub that has crashed, when the next start was decided.</summary>
        private DateTime started;
        private int unclear;

        /// <summary>For the log.</summary>
        public string Line { get; private set; }
        /// <summary>Before the start that was just decided.</summary>
        public int PauseMs { get; private set; }
        /// <summary>How long to wait when no hub is started, unless hub.json changes.</summary>
        public int LookAgainMs { get; private set; }

        /// <param name="stop">When `mctl hub stop` was last run. MinValue: never, or by an older `mctl`, which does not write it down.</param>
        public Care(bool startsHub, DateTime stop, DateTime now)
        {
            isFirst = startsHub;
            again = startsHub ? -1 : 0;
            stopOver = stop;
            known = now;
        }

        /// <param name="stopBefore">When the last stop was, read before the hub was asked for. Only that one is over when a hub runs.</param>
        /// <param name="stop">The same, read after it, so that no stop is missed before a start.</param>
        public Next After(HubState hub, DateTime stopBefore, DateTime stop, DateTime now)
        {
            LookAgainMs = int.MaxValue;
            switch (hub.Is)
            {
                case HubIs.Running:
                    // The first one, or one of somebody else. What was before is over.
                    if (isFirst || !isOwn) again = 0;
                    isFirst = isOwn = false;
                    if (known == DateTime.MaxValue) known = now;
                    stopOver = stopBefore;
                    return Until(Next.Watch, "the hub runs, and is looked after");
                case HubIs.Unclear:
                    LookAgainMs = Pauses.Unclear(unclear++);
                    Line = "the hub is left alone: " + hub.Said;
                    return Next.Wait;
            }
            // None runs, so the last start of this program brings none any more. Unless nobody has seen its end.
            if (known != DateTime.MaxValue) isOwn = false;
            bool isNew = hub.Is == HubIs.Crashed && hub.Started > known;
            if (isNew)
            {
                again = 0;
                isFirst = false;
                known = hub.Started;
            }
            bool isStopped = hub.Is == HubIs.Stopped && !isFirst;
            if (isStopped || (stop != stopOver && !(isNew && hub.Started > stop)))
            {
                isFirst = false;
                return Until(Next.Wait, "the hub was stopped, and stays so until somebody starts it");
            }
            stopOver = stop;
            if (again == Most)
                return Until(Next.Wait, "the hub is not started again: " + Most + " times were not enough. 'mctl hub status' says where its log is");
            again++;
            wasFirst = isFirst;
            started = hub.Started;
            PauseMs = PausesMs[again];
            Line = again == 0 ? "no hub runs yet, and it is started"
                : "the hub " + (isFirst ? "did not start" : "ended and nobody has stopped it") + ", so it is started again (" + again + " of " + Most + ")";
            return Next.Start;
        }

        /// <summary>Until a hub ends or another one comes. So what was unclear before is over.</summary>
        private Next Until(Next next, string line)
        {
            unclear = 0;
            Line = line;
            return next;
        }

        /// <summary>
        /// Asked once more right before the start, because the pause is long enough for the user to stop the hub, or to start one
        /// himself. False: no hub is started, and everything is looked at anew.
        /// </summary>
        public bool MayStart(HubState hub, DateTime stop)
        {
            // Another one can have crashed meanwhile, and that one is looked at anew.
            if (hub.Is == HubIs.Stopped || (hub.Is == HubIs.Crashed && hub.Started == started))
            {
                if (stop == stopOver && (hub.Is == HubIs.Crashed || wasFirst))
                {
                    unclear = 0;
                    return true;
                }
                isFirst = false;
                LookAgainMs = SoonMs;
                Line = "the hub was stopped while its start was waiting, so it is not started";
                return false;
            }
            LookAgainMs = SoonMs;
            if (hub.Is == HubIs.Unclear)
            {
                // This was no try. But the wait gets longer each time, also when the answers in between are clear. Otherwise this
                // would go on for ever, every few seconds.
                again--;
                LookAgainMs = Pauses.Unclear(unclear++);
            }
            Line = "the start is given up, because something else is with the hub now";
            return false;
        }

        /// <summary>The start that MayStart has allowed is over, whether a hub runs now or not.</summary>
        /// <param name="isSeen">False: the program has not waited for its end, so its hub can still come, at any time.</param>
        public void StartIsOver(DateTime now, bool isSeen)
        {
            isOwn = true;
            if (!isSeen) known = DateTime.MaxValue;
            // Never earlier than before, when the clock was set back: a hub that has been counted would be a new one again.
            else if (now > known) known = now;
        }
    }

    /// <summary>
    /// Which Node runs `mctl`. First the one that was written down when m-control was installed: it has worked. When that one was
    /// updated to another folder, the one of the PATH, and then the folder that the installer of Node takes.
    /// </summary>
    public sealed class Node
    {
        public string File;
        /// <summary>For the log, which has no path.</summary>
        public string Which;

        public static Node Find(string recorded, string path, string programFiles, Predicate<string> exists)
        {
            if (recorded != "" && exists(recorded)) return Of(recorded, "the one that was written down");
            foreach (string entry in (path ?? "").Split(';'))
            {
                string folder = entry.Trim().Trim('"');
                // Not a folder that depends on where this program was started.
                if (!Regex.IsMatch(folder, @"^(?:[A-Za-z]:[\\/]|\\\\)")) continue;
                string file = folder.TrimEnd('\\', '/') + @"\node.exe";
                if (exists(file)) return Of(file, "the one of the PATH");
            }
            string usual = programFiles + @"\nodejs\node.exe";
            return !string.IsNullOrEmpty(programFiles) && exists(usual) ? Of(usual, "the one in its usual folder") : null;
        }

        private static Node Of(string file, string which)
        {
            Node found = new Node();
            found.File = file;
            found.Which = which;
            return found;
        }
    }

    /// <summary>What the window shows while there is no dashboard to show.</summary>
    public static class OwnPage
    {
        // The colours of the theme that a page starts with, from packages/tokens. test/kiosk.test.ts compares them.
        public const string Ground = "#11171b", Ink = "#e9eff2", Mute = "#a5b4bc";

        public const string Is = "The hub does not answer.";
        public const string Start = "Start it with", More = "This window goes on by itself.";

        public static readonly string Html =
            "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>m-control</title>"
            + "<style>html{background:" + Ground + ";color:" + Ink + ";font:28px 'Segoe UI',sans-serif}"
            + "body{margin:0;height:100vh;display:flex;flex-direction:column;justify-content:center;padding:0 48px;box-sizing:border-box}"
            + "h1{font-size:44px;margin:0 0 12px}p{margin:0;color:" + Mute + "}code{color:" + Ink + "}</style>"
            + "<h1>" + Is + "</h1><p>" + Start + " <code>mctl hub start</code>. <code>mctl hub status</code> says more. " + More + "</p></html>";
    }
}
