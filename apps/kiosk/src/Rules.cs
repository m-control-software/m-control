// What the window decides without asking Windows or the hub. The tests are in ../test/RulesTests.cs.

using System;
using System.Collections.Generic;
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
            "m-control-window.exe --node=<node.exe> --mctl=<index.js of mctl> [--screen=<model or name>]\n"
            + "m-control-window.exe --check [--screen=<model or name>]   List the screens, show no window, and say which screen it would take\n"
            + "m-control-window.exe --stop                               End the window that runs from this folder";

        public string Node = "";
        public string Mctl = "";
        /// <summary>The id of a model or the name of a screen. null: the user has named none.</summary>
        public string Screen;
        public bool Check;
        public bool Stop;

        public static Options Parse(string[] args)
        {
            Options made = new Options();
            foreach (string one in args)
            {
                if (one == "--check") made.Check = true;
                else if (one == "--stop") made.Stop = true;
                else if (one.StartsWith("--node=", StringComparison.Ordinal)) made.Node = ValueOf(one);
                else if (one.StartsWith("--mctl=", StringComparison.Ordinal)) made.Mctl = ValueOf(one);
                else if (one.StartsWith("--screen=", StringComparison.Ordinal)) made.Screen = ValueOf(one);
                // So `--demo` is refused too: this window never shows made-up sessions.
                else throw new UsageException("This option is not known.\n" + Usage);
            }
            if (!made.Check && !made.Stop && (made.Node == "" || made.Mctl == ""))
                throw new UsageException("--node and --mctl are missing.\n" + Usage);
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
            "(() => { let timer, x = 0, y = 0; const stop = () => clearTimeout(timer);"
            + "addEventListener('pointerdown', (e) => { stop(); x = e.clientX; y = e.clientY;"
            + "if (x >= innerWidth - " + Size + " && y <= " + Size + ") timer = setTimeout(() => chrome.webview.postMessage('" + Word + "'), " + HoldMs + ") }, true);"
            + "addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 20) stop() }, true);"
            + "for (const end of ['pointerup', 'pointercancel', 'blur']) addEventListener(end, stop, true) })()";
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
