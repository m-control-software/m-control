// The tests of what the window decides without Windows. test/kiosk.int.test.ts compiles this with the
// compiler of Windows, runs it, and shows each line. A framework for tests would be a dependency.

using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;

namespace MControl.Kiosk.Tests
{
    public static class RulesTests
    {
        private static int failed;

        private static void Test(string name, Action body)
        {
            try
            {
                body();
                Console.WriteLine("ok " + name);
            }
            catch (Exception fault)
            {
                failed++;
                Console.WriteLine("FAILED " + name + ": " + fault.Message);
            }
        }

        private static void Equal(object expected, object actual)
        {
            if (!object.Equals(expected, actual))
                throw new Exception("expected <" + (expected ?? "null") + "> but got <" + (actual ?? "null") + ">");
        }

        private static Screen Of(string name, string model, bool primary)
        {
            Screen made = new Screen();
            made.Name = @"\\.\" + name;
            if (model != null) made.Models.AddRange(model.Split('+'));
            made.Primary = primary;
            return made;
        }

        private static void Chooses(string expected, string wanted, params Screen[] screens)
        {
            Takes(expected, Wish.ByHand(wanted), screens);
        }

        private static void Takes(string expected, Wish wish, params Screen[] screens)
        {
            ScreenChoice choice = ScreenChoice.Choose(screens, wish);
            Equal(expected, choice.Screen == null ? null : choice.Screen.Name.Substring(4));
            Equal(expected == null, choice.WhyNot != null);
        }

        private static string WhyNot(string wanted, params Screen[] screens)
        {
            return ScreenChoice.Choose(screens, Wish.ByHand(wanted)).WhyNot;
        }

        private static HubState Says(int code, string output, string errors)
        {
            Said said = new Said();
            said.Code = code;
            said.Output = output;
            said.Errors = errors;
            return HubState.Of(said);
        }

        private static HubState Is(HubIs state)
        {
            HubState made = new HubState();
            made.Is = state;
            return made;
        }

        private static string NodeOf(string recorded, string path, params string[] there)
        {
            Node found = Node.Find(recorded, path, "C:\\programs", delegate(string file) { return Array.IndexOf(there, file) >= 0; });
            return found == null ? null : found.File;
        }

        private static void Refuses(params string[] args)
        {
            try { Options.Parse(args); }
            catch (UsageException) { return; }
            throw new Exception("it was taken");
        }

        public static int Main()
        {
            Screen laptop = Of("DISPLAY1", "LEN1234", true);
            Screen desk = Of("DISPLAY3", "DEL5678", false);

            // The window is on its screen and on no other.
            Test("the screen is there", delegate { Chooses("DISPLAY2", null, laptop, Of("DISPLAY2", "CRXED00", false), desk); });
            Test("the screen is not there", delegate
            {
                Chooses(null, null, laptop, desk);
                Equal("no screen was named, and the one that is taken then, a Xeneon Edge (CRXED00), is not there. To change that, name another one with --screen, by its model or its name",
                    WhyNot(null, laptop, desk));
                Equal("no screen is ABC0001. To change that, name another one with --screen, by its model or its name", WhyNot("ABC0001", laptop, desk));
            });
            Test("no screen at all", delegate { Chooses(null, null); });
            Test("another screen has its place", delegate { Chooses("DISPLAY7", null, desk, Of("DISPLAY7", "CRXED00", false), Of("DISPLAY2", "LEN1234", true)); });
            Test("two screens match", delegate
            {
                Chooses(null, null, laptop, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false));
                Equal("2 screens are CRXED00, and nothing says which one",
                    WhyNot(null, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false)));
            });
            Test("one of two that match, named by its name", delegate { Chooses("DISPLAY4", @"\\.\DISPLAY4", laptop, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false)); });
            Test("the primary screen only when the user has named it", delegate
            {
                Chooses(null, null, Of("DISPLAY1", "CRXED00", true), desk);
                Chooses("DISPLAY1", "CRXED00", Of("DISPLAY1", "CRXED00", true), desk);
                Chooses("DISPLAY1", @"\\.\DISPLAY1", laptop, desk);
            });
            Test("a screen that the user has named, in other letters", delegate { Chooses("DISPLAY3", "del5678", laptop, desk, Of("DISPLAY2", "CRXED00", false)); });
            Test("the default is not taken when the user has named another one that is away", delegate { Chooses(null, "DEL5678", laptop, Of("DISPLAY2", "CRXED00", false)); });
            Test("a screen that shows the picture of another screen", delegate
            {
                Chooses(null, null, Of("DISPLAY1", "LEN1234+CRXED00", false));
                Chooses("DISPLAY1", @"\\.\DISPLAY1", Of("DISPLAY1", "LEN1234+CRXED00", false));
            });
            Test("a screen whose model Windows does not know", delegate { Chooses(null, null, Of("DISPLAY1", null, false)); });

            // What the config says.
            Test("the config names the model", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\" del5678 \"}}");
                Equal("del5678", wish.Screen);
                Takes("DISPLAY3", wish, laptop, desk, Of("DISPLAY2", "CRXED00", false));
            });
            Test("a screen of the config that has become the primary one is not covered", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\"DEL5678\"}}");
                Takes(null, wish, Of("DISPLAY3", "DEL5678", true));
                Equal("DEL5678 is the primary screen now, and the window would lie over everything there",
                    ScreenChoice.Choose(new Screen[] { Of("DISPLAY3", "DEL5678", true) }, wish).WhyNot);
            });
            Test("the config names no screen", delegate
            {
                foreach (string json in new string[] { null, "{\"configVersion\":1}", "{\"configVersion\":1,\"window\":null}", "{\"configVersion\":1,\"window\":{}}",
                    "{\"configVersion\":1,\"window\":{\"screen\":null}}", "{\"configVersion\":1,\"window\":{\"screen\":\" \"}}" })
                    Takes("DISPLAY2", Wish.InConfig(json), laptop, Of("DISPLAY2", "CRXED00", false));
            });
            Test("the config wants no window", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\"none\"}}");
                Takes(null, wish, laptop, Of("DISPLAY2", "CRXED00", false));
                Equal(false, wish.IsWrong);
            });
            Test("a config that cannot be used gives no window, and shows no value", delegate
            {
                foreach (string json in new string[] { "{", "[]", "", "{\"configVersion\":2}", "{\"window\":{}}", "{\"configVersion\":1,\"window\":\"s3cret\"}",
                    "{\"configVersion\":1,\"window\":{\"screen\":7}}", "{\"configVersion\":1,\"window\":{\"screen\":\"s3cret\"}}",
                    "{\"configVersion\":1,\"window\":{\"screen\":\"\\\\\\\\.\\\\DISPLAY2\"}}" })
                {
                    Wish wish = Wish.InConfig(json);
                    Equal(true, wish.IsWrong);
                    Equal(false, wish.NoWindow.Contains("s3cret"));
                    Takes(null, wish, Of("DISPLAY2", "CRXED00", false));
                }
            });

            // The hub is looked after.
            Test("what mctl says about the hub", delegate
            {
                Equal(HubIs.Running, Says(0, "The hub runs.\n  Process:  1234\n", "").Is);
                Equal(1234, Says(0, "The hub runs.\n  Process:  1234\n", "").Process);
                Equal(HubIs.Stopped, Says(1, "No hub runs.\nStart it with: mctl hub start\n", "").Is);
                Equal(HubIs.Crashed, Says(1, "No hub runs.\nThe last one did not stop cleanly:\n", "").Is);
                Equal(HubIs.Stopped, Says(1, "No hub runs.\nThe last one did not stop cleanly:\nIt was told to stop.\n", "").Is);
                Equal(HubIs.Unclear, Says(1, "The hub is starting.\n  Process:  1234\n", "").Is);
                Equal("A hub runs, but it does not answer.", Says(1, "", "A hub runs, but it does not answer.\nmore").Said);
                Equal(HubIs.Unclear, Says(-1, "", "").Is);
            });
            Test("after the logon a hub is started, whatever was before", delegate
            {
                foreach (HubIs before in new HubIs[] { HubIs.Stopped, HubIs.Crashed })
                {
                    Care care = new Care(true);
                    Equal(Next.Start, care.After(Is(before)));
                    Equal(0, care.PauseMs);
                    Equal(Next.Watch, care.After(Is(HubIs.Running)));
                }
                Equal(Next.Watch, new Care(true).After(Is(HubIs.Running)));
            });
            Test("a first start that fails is tried three times more", delegate
            {
                Care care = new Care(true);
                for (int i = 0; i < 1 + Care.Most; i++) Equal(Next.Start, care.After(Is(HubIs.Stopped)));
                Equal(30000, care.PauseMs);
                Equal(Next.Wait, care.After(Is(HubIs.Stopped)));
            });
            Test("after a crash it is started again, three times at most, and then quiet", delegate
            {
                Care care = new Care(true);
                care.After(Is(HubIs.Stopped));
                for (int i = 1; i <= Care.Most; i++)
                {
                    Equal(Next.Watch, care.After(Is(HubIs.Running)));
                    Equal(Next.Start, care.After(Is(HubIs.Crashed)));
                    Equal("the hub ended and nobody has stopped it, so it is started again (" + i + " of 3)", care.Line);
                }
                Equal(Next.Watch, care.After(Is(HubIs.Running)));
                Equal(Next.Wait, care.After(Is(HubIs.Crashed)));
                Equal(Next.Wait, care.After(Is(HubIs.Crashed)));
                Equal(true, care.Line.Contains("not started again"));
                // The user starts one: that is a new beginning.
                Equal(Next.Watch, care.After(Is(HubIs.Running)));
                Equal(Next.Start, care.After(Is(HubIs.Crashed)));
            });
            Test("a hub that the user has stopped stays so", delegate
            {
                Care care = new Care(true);
                care.After(Is(HubIs.Running));
                Equal(Next.Wait, care.After(Is(HubIs.Stopped)));
                // Also when he does it while it is being started again.
                care.After(Is(HubIs.Running));
                Equal(Next.Start, care.After(Is(HubIs.Crashed)));
                Equal(Next.Wait, care.After(Is(HubIs.Stopped)));
            });
            Test("a stop wins also while the next start is waiting", delegate
            {
                // After a crash, and after a first start that has failed: then no record is there that could say it.
                foreach (bool isFirst in new bool[] { false, true })
                {
                    Care care = new Care(true);
                    care.After(Is(HubIs.Stopped));
                    if (!isFirst) care.After(Is(HubIs.Running));
                    HubIs before = isFirst ? HubIs.Stopped : HubIs.Crashed;
                    Equal(Next.Start, care.After(Is(before)));
                    Equal(true, care.MayStart(Is(before), false));
                    Equal(Next.Start, care.After(Is(before)));
                    Equal(false, care.MayStart(Is(before), true));
                    Equal(true, care.Line.Contains("was stopped while"));
                    Equal(Next.Wait, care.After(Is(HubIs.Stopped)));
                }
            });
            Test("an older mctl says of a stop only that no hub runs", delegate
            {
                Care care = new Care(true);
                care.After(Is(HubIs.Running));
                care.After(Is(HubIs.Crashed));
                Equal(false, care.MayStart(Is(HubIs.Stopped), false));
                Equal(Next.Wait, care.After(Is(HubIs.Stopped)));
            });
            Test("a hub that somebody starts while the next start is waiting is the one to look after", delegate
            {
                Care care = new Care(true);
                care.After(Is(HubIs.Running));
                care.After(Is(HubIs.Crashed));
                Equal(false, care.MayStart(Is(HubIs.Running), false));
                Equal(Next.Watch, care.After(Is(HubIs.Running)));
                // Not one of this program, so the count begins anew.
                for (int i = 1; i <= Care.Most; i++) Equal(Next.Start, care.After(Is(HubIs.Crashed)));
                Equal(Next.Wait, care.After(Is(HubIs.Crashed)));
            });
            Test("after an update no hub is started when none ran", delegate { Equal(Next.Wait, new Care(false).After(Is(HubIs.Stopped))); });
            Test("a hub that hangs, or another program in its place, is left alone", delegate { Equal(Next.Wait, new Care(true).After(Is(HubIs.Unclear))); });
            Test("the pauses while nothing is clear", delegate
            {
                Equal(15000, Pauses.Unclear(0));
                Equal(30000, Pauses.Unclear(1));
                Equal(600000, Pauses.Unclear(1000));
            });
            Test("which Node is taken", delegate
            {
                const string path = "relative;C:\\;\"C:\\new node\\\";C:\\other";
                Equal("C:\\old\\node.exe", NodeOf("C:\\old\\node.exe", path, "C:\\old\\node.exe", "C:\\other\\node.exe"));
                Equal("C:\\new node\\node.exe", NodeOf("C:\\old\\node.exe", path, "C:\\new node\\node.exe", "C:\\other\\node.exe", "relative\\node.exe"));
                Equal("C:\\programs\\nodejs\\node.exe", NodeOf("", null, "C:\\programs\\nodejs\\node.exe"));
                Equal(null, NodeOf("", path, "relative\\node.exe"));
            });

            // The window leads nowhere else.
            Test("the address of the hub is read from the file of mctl", delegate
            {
                Equal("http://127.0.0.1:29640", Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://127.0.0.1:29640/#code=abc\">"));
                Equal(null, Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://example.com/#code=abc\">"));
                Equal(null, Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://127.0.0.1:80.example.com/#code=abc\">"));
                Equal(null, Addresses.HubIn(""));
            });
            Test("only the hub may be shown", delegate
            {
                const string hub = "http://127.0.0.1:29640";
                foreach (string good in new string[] { hub, hub + "/", hub + "/#/settings", hub + "/?a=b#code=x" })
                    Equal(good, Addresses.IsOfHub(good, hub) ? good : null);
                foreach (string bad in new string[] { "http://127.0.0.1:29641/", "https://127.0.0.1:29640/", "http://localhost:29640/",
                    "http://127.0.0.1:29640@example.com/", "http://x@127.0.0.1:29640/", "https://example.com/", "file:///C:/x.html", "about:blank", "javascript:alert(1)", "" })
                    Equal(null, Addresses.IsOfHub(bad, hub) ? bad : null);
                Equal(false, Addresses.IsOfHub(hub, null));
            });

            // People paste the log.
            Test("the log has no path, no user and no code", delegate
            {
                string users = "C:" + @"\Users\";
                Equal("The hub cannot write there: <path>", Clean.Line("The hub cannot write there: " + users + @"jo smith\.m-control", "jo"));
                Equal("open <path> failed", Clean.Line("open '" + users + @"jo smith\a b.js' failed", ""));
                Equal("at <path>", Clean.Line("at file:///C:/a/open.html#code=s3cret", ""));
                Equal("at <path>", Clean.Line(@"at \\server\share\jo", "jo"));
                Equal("it is <user>, not john", Clean.Line("it is Jo, not john", "jo"));
                Equal("http://127.0.0.1:1/#code=<code>", Clean.Line("http://127.0.0.1:1/#code=s3cret", ""));
                Equal("one two", Clean.Line("one\r\ntwo", ""));
            });
            Test("the log keeps the name of a screen", delegate { Equal(@"\\.\DISPLAY2  2560x720", Clean.Line(@"\\.\DISPLAY2  2560x720", "")); });
            Test("the first line of what a program said", delegate
            {
                Equal("No hub runs.", Clean.FirstLine("\r\n No hub runs.\r\nStart it."));
                Equal("it said nothing", Clean.FirstLine(""));
            });

            Test("a log that is full makes room, and the one before stays", delegate
            {
                string folder = Path.Combine(Path.GetTempPath(), "kiosk-log-" + Guid.NewGuid());
                Directory.CreateDirectory(folder);
                try
                {
                    string file = Path.Combine(folder, "window.log");
                    Log log = new Log(file, 200);
                    for (int i = 0; i < 20; i++) log.Write("line " + i + " of a log that gets full");
                    Equal(2, Directory.GetFiles(folder).Length);
                    string now = File.ReadAllText(file), before = File.ReadAllText(file + ".1");
                    Equal(true, now.Contains("line 19 ") && !now.Contains("line 0 ") && now.Length < 400);
                    // Nothing is missing between the two.
                    int first = int.Parse(Regex.Match(now, "line (\\d+)").Groups[1].Value);
                    Equal(true, before.Contains("line " + (first - 1) + " "));
                }
                finally { Directory.Delete(folder, true); }
            });
            Test("a log that somebody has open costs a line, and nothing else", delegate
            {
                string file = Path.GetTempFileName();
                try
                {
                    using (File.Open(file, FileMode.Open, FileAccess.Read, FileShare.None)) new Log(file, 200).Write("lost");
                    new Log(file, 200).Write("kept");
                    Equal(true, File.ReadAllText(file).TrimEnd().EndsWith(" kept"));
                }
                finally { File.Delete(file); }
            });

            // Who has the keyboard.
            Test("the keyboard: who had it before, and when it went", delegate
            {
                Keyboard keyboard = new Keyboard();
                DateTime at = new DateTime(2027, 1, 1);
                IntPtr editor = new IntPtr(1), ours = new IntPtr(2), other = new IntPtr(3);
                Equal(null, keyboard.Went(editor, "notepad", false, at));
                Equal("THIS WINDOW HAS THE KEYBOARD (time 1). Before it: notepad", keyboard.Went(ours, "m-control-window", true, at));
                Equal(editor, keyboard.Before);
                Equal(null, keyboard.Went(ours, "m-control-window", true, at));
                Equal("the keyboard went to Code after 250 ms", keyboard.Went(other, "Code", false, at.AddMilliseconds(250)));
                Equal(other, keyboard.Before);
                Equal(1, keyboard.Times);
            });
            Test("the keyboard: nobody has it for a moment", delegate
            {
                Keyboard keyboard = new Keyboard();
                Equal(null, keyboard.Went(IntPtr.Zero, "", false, DateTime.Now));
                Equal("THIS WINDOW HAS THE KEYBOARD (time 1). Before it: nobody", keyboard.Went(new IntPtr(2), "m-control-window", true, DateTime.Now));
                Equal(null, keyboard.Went(IntPtr.Zero, "", false, DateTime.Now));
                Equal(true, keyboard.IsHere);
            });

            Test("the hub is tried again within 15 seconds, however often it failed", delegate
            {
                Equal(2000, Pauses.After(0));
                Equal(2000, Pauses.After(1));
                Equal(3000, Pauses.After(2));
                Equal(10000, Pauses.After(1000));
            });

            Test("what it is started with", delegate
            {
                Options all = Options.Parse(new string[] { "--node=C:\\a b\\node.exe", "--mctl=x=y.js", "--screen=DEL5678" });
                Equal("C:\\a b\\node.exe", all.Node);
                Equal("x=y.js", all.Mctl);
                Equal("DEL5678", all.Screen);
                Equal(null, Options.Parse(new string[] { "--check" }).Screen);
                Equal(true, Options.Parse(new string[] { "--stop" }).Stop);
                Equal(true, all.IsOfCheckout);
                Equal(false, Options.Parse(new string[0]).IsOfCheckout);
                Equal(true, Options.Parse(new string[] { "--after-switch" }).AfterSwitch);
            });
            Test("what it refuses, a demo too", delegate
            {
                Refuses("--demo");
                Refuses("--node=a");
                Refuses("--mctl=b");
                Refuses("--check", "--screen=");
                Refuses("--node=a", "--mctl=b", "--demo");
                Refuses("--node=a", "--mctl=b", "--demo=twenty");
            });

            return failed == 0 ? 0 : 1;
        }
    }
}
