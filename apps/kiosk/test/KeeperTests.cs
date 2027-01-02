// The tests of what looks after the hub, with its files, its threads and an `mctl` that says what a test wants. What it decides is
// in RulesTests.cs. Here is only that it hands the right things over, and no order of events depends on how fast a computer is.
// test/kiosk.int.test.ts compiles and starts this. Its one argument is the Node that runs that `mctl`.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Threading;

namespace MControl.Kiosk.Tests
{
    public static class KeeperTests
    {
        private const int LimitMs = 30000, RestMs = 2000;
        private static string node;
        private static int failed;

        /// <summary>A state folder, and a keeper of its own with the `mctl` that answers from it.</summary>
        private sealed class Place : IDisposable
        {
            private readonly string folder = Path.Combine(Path.GetTempPath(), "keeper-" + Guid.NewGuid());
            public readonly Keeper Keeper;

            public Place(int startMs)
            {
                Directory.CreateDirectory(folder);
                File.WriteAllText(At("mctl.js"),
                    "const fs = require('fs'), at = (name) => require('path').join(__dirname, name), what = process.argv.slice(2).join(' ');"
                    + "const calls = fs.readFileSync(at('calls.txt'), 'utf8') + what + '\\n'; fs.writeFileSync(at('calls.txt'), calls);"
                    + "if (what === 'hub status') { const [, code, said] = /^(\\d)([^]*)$/.exec(fs.readFileSync(at('says.txt'), 'utf8'));"
                    // The user stops the hub while this question is on its way.
                    + "if (fs.existsSync(at('stop-at-' + calls.match(/status/g).length))) fs.writeFileSync(at('hub-stop.txt'), 'now');"
                    + "process.stdout.write(said); process.exitCode = Number(code) }"
                    + "if (what === 'hub start') { const next = at('says-after-start.txt'); if (fs.existsSync(next)) fs.renameSync(next, at('says.txt'));"
                    + "if (fs.existsSync(at('hangs'))) setInterval(() => {}, 1000) }");
                File.WriteAllText(At("calls.txt"), "");
                // It begins as after an update: then it starts a hub only after a crash.
                Keeper = new Keeper(new Mctl(node, At("mctl.js"), new Log(At("log.txt"), 100000)), At("hub.json"), new Log(At("log.txt"), 100000), false, startMs);
            }

            private string At(string name) { return Path.Combine(folder, name); }
            /// <summary>So that the others can write meanwhile. File.ReadAllText keeps them out, and that costs the log a line.</summary>
            private string Read(string name)
            {
                if (!File.Exists(At(name))) return "";
                using (FileStream file = new FileStream(At(name), FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
                using (StreamReader reader = new StreamReader(file)) return reader.ReadToEnd();
            }
            public string[] Calls { get { return Read("calls.txt").Split(new char[] { '\n' }, StringSplitOptions.RemoveEmptyEntries); } }
            public string Logged { get { return Read("log.txt"); } }

            public void Runs(int process)
            {
                File.WriteAllText(At("says.txt"), "0The hub runs.\n  Process:  " + process + "\n");
            }

            public void HasCrashed(DateTime started) { HasCrashed("says.txt", started); }
            /// <summary>The hub of the next start of the program crashes at once. `hangs`: and that start does not end.</summary>
            public void CrashesAfterStart(DateTime started, bool hangs)
            {
                HasCrashed("says-after-start.txt", started);
                if (hangs) File.WriteAllText(At("hangs"), "");
            }

            private void HasCrashed(string file, DateTime started)
            {
                File.WriteAllText(At(file), "1No hub runs.\nThe last one, 1.0.0 (a folder), started at "
                    + started.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'") + " and did not stop cleanly:\nit crashed.\n");
            }

            /// <summary>What `mctl hub stop` writes first.</summary>
            public void UserStops(DateTime when)
            {
                File.WriteAllText(At("hub-stop.txt"), "then\n");
                File.SetLastWriteTimeUtc(At("hub-stop.txt"), when);
            }

            /// <summary>He does it while `mctl` answers for this time.</summary>
            public void UserStopsAtQuestion(int number) { File.WriteAllText(At("stop-at-" + number), ""); }

            public void UntilLogged(string what) { Until("the log says " + what, delegate { return Logged.Contains(what); }); }

            public void Until(string what, Func<bool> isSo)
            {
                for (Stopwatch waited = Stopwatch.StartNew(); !isSo(); Thread.Sleep(50))
                    if (waited.ElapsedMilliseconds > LimitMs) throw new Exception("not within " + LimitMs / 1000 + " s: " + what + ". Its log: " + Logged);
            }

            public void Dispose()
            {
                Keeper.End();
                // Its last question can be on its way.
                for (int i = 0; i < 20 && Directory.Exists(folder); i++)
                {
                    try { Directory.Delete(folder, true); }
                    catch (IOException) { Thread.Sleep(100); }
                    catch (UnauthorizedAccessException) { Thread.Sleep(100); }
                }
            }
        }

        /// <summary>A process that stands for the hub. It ends with its test, also when that one fails.</summary>
        private sealed class Hub : IDisposable
        {
            private readonly Process process =
                Process.Start(new ProcessStartInfo(node, "-e \"setInterval(() => {}, 1000)\"") { UseShellExecute = false, CreateNoWindow = true });
            public int Id { get { return process.Id; } }
            public void Dispose()
            {
                if (!process.HasExited) process.Kill();
                process.Dispose();
            }
        }

        /// <summary>At rest the program does nothing. What it asks `mctl` costs another process, so its own time does not show it.</summary>
        private static void IsOneQuestion(Place place)
        {
            string calls = string.Join(", ", place.Calls);
            if (calls != "hub status") throw new Exception("it asked " + calls);
        }

        /// <summary>The count goes on, and does not begin anew.</summary>
        private static void IsNextTry(Place place)
        {
            place.UntilLogged("(2 of 3)");
            // Not in the log: a line that comes twice is written once. The next start is 15 seconds away.
            int starts = Array.FindAll(place.Calls, delegate(string call) { return call == "hub start"; }).Length;
            if (starts != 1) throw new Exception("its own hub was taken for one of somebody else, after " + starts + " starts");
        }

        private static Thread Test(string name, Action<Place> body) { return Test(name, body, 60000); }

        private static Thread Test(string name, Action<Place> body, int startMs)
        {
            Thread thread = new Thread(delegate()
            {
                try
                {
                    using (Place place = new Place(startMs)) body(place);
                    Console.WriteLine("ok " + name);
                }
                catch (Exception fault)
                {
                    Interlocked.Increment(ref failed);
                    Console.WriteLine("FAILED " + name + ": " + fault.Message.Replace("\r", "").Replace("\n", " | "));
                }
            });
            thread.Start();
            return thread;
        }

        public static int Main(string[] args)
        {
            node = args[0];
            DateTime now = DateTime.UtcNow;
            // All at once: each one mostly waits.
            List<Thread> all = new List<Thread>();
            all.Add(Test("stopped, started by the user, and crashed before a look: it is started again, and its own hub is one of three", delegate(Place place)
            {
                // All after the program has begun, and its own hub before that start is over: the pause takes five seconds.
                DateTime begun = DateTime.UtcNow;
                place.UserStops(begun.AddMilliseconds(100));
                place.HasCrashed(begun.AddMilliseconds(200));
                place.CrashesAfterStart(begun.AddSeconds(2), false);
                place.Keeper.Start();
                place.Until("the hub is started", delegate { return Array.IndexOf(place.Calls, "hub start") >= 0; });
                IsNextTry(place);
            }));
            all.Add(Test("a start that takes too long: its hub is one of three as well", delegate(Place place)
            {
                place.HasCrashed(now.AddSeconds(-10));
                place.CrashesAfterStart(now.AddHours(1), true);
                place.Keeper.Start();
                place.UntilLogged("did not end within");
                IsNextTry(place);
            }, 2000));
            all.Add(Test("crashed, and stopped while mctl says so: it is left alone, and nobody is asked again", delegate(Place place)
            {
                place.HasCrashed(now.AddSeconds(-20));
                place.UserStopsAtQuestion(1);
                place.Keeper.Start();
                place.UntilLogged("the hub was stopped, and stays so");
                if (place.Logged.Contains("started again")) throw new Exception("it did not see the stop at once: " + place.Logged);
                Thread.Sleep(RestMs);
                IsOneQuestion(place);
            }));
            all.Add(Test("stopped while the program asks right before a start: that start does not happen", delegate(Place place)
            {
                place.HasCrashed(now.AddSeconds(-20));
                place.UserStopsAtQuestion(2);
                place.Keeper.Start();
                place.UntilLogged("was stopped while its start was waiting");
            }));
            all.Add(Test("a hub runs: nobody is asked again until it ends, and a stop from before is over", delegate(Place place)
            {
                using (Hub hub = new Hub())
                {
                    place.Runs(hub.Id);
                    // The clock was set back since: the stop seems to be the later one.
                    place.UserStops(now.AddHours(1));
                    place.Keeper.Start();
                    place.UntilLogged("is looked after");
                    Thread.Sleep(RestMs);
                    IsOneQuestion(place);
                    place.HasCrashed(now);
                }
                place.UntilLogged("(1 of 3)");
            }));
            all.Add(Test("stopped while mctl says that the hub runs: that stop counts", delegate(Place place)
            {
                using (Hub hub = new Hub())
                {
                    place.Runs(hub.Id);
                    place.UserStopsAtQuestion(1);
                    place.Keeper.Start();
                    place.UntilLogged("is looked after");
                    place.HasCrashed(now);
                }
                place.UntilLogged("the hub was stopped, and stays so");
            }));
            all.Add(Test("the user logs off, and Windows ends the hub: that is no crash", delegate(Place place)
            {
                using (Hub hub = new Hub())
                {
                    place.Runs(hub.Id);
                    place.Keeper.Start();
                    place.UntilLogged("is looked after");
                    place.Keeper.Leave();
                    place.HasCrashed(now);
                }
                place.UntilLogged("the hub ended");
                // Without the logoff it would look after three seconds.
                Thread.Sleep(5000);
                IsOneQuestion(place);
            }));
            foreach (Thread one in all) one.Join();
            return failed == 0 ? 0 : 1;
        }
    }
}
