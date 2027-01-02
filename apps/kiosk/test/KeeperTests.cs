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
        private const int LimitMs = 30000;
        private static string node;
        private static int failed;

        /// <summary>A state folder, and a keeper of its own with the `mctl` that answers from it.</summary>
        private sealed class Place : IDisposable
        {
            private readonly string folder = Path.Combine(Path.GetTempPath(), "keeper-" + Guid.NewGuid());
            public readonly Keeper Keeper;

            public Place()
            {
                Directory.CreateDirectory(folder);
                File.WriteAllText(At("mctl.js"),
                    "const fs = require('fs'), at = (name) => require('path').join(__dirname, name), what = process.argv.slice(2).join(' ');"
                    + "fs.appendFileSync(at('calls.txt'), what + '\\n');"
                    + "if (what === 'hub status') { const [, code, said] = /^(\\d)([^]*)$/.exec(fs.readFileSync(at('says.txt'), 'utf8'));"
                    + "process.stdout.write(said); process.exitCode = Number(code) }");
                // It begins as after an update: then it starts a hub only after a crash.
                Keeper = new Keeper(new Mctl(node, At("mctl.js"), new Log(At("log.txt"), 100000)), At("hub.json"), new Log(At("log.txt"), 100000), false);
            }

            private string At(string name) { return Path.Combine(folder, name); }
            private string Read(string name) { return File.Exists(At(name)) ? File.ReadAllText(At(name)) : ""; }
            public string Calls { get { return Read("calls.txt"); } }
            public string Logged { get { return Read("log.txt"); } }

            public void Runs(int process)
            {
                File.WriteAllText(At("says.txt"), "0The hub runs.\n  Process:  " + process + "\n");
            }

            public void HasCrashed(DateTime started)
            {
                File.WriteAllText(At("says.txt"), "1No hub runs.\nThe last one, 1.0.0 (a folder), started at "
                    + started.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'") + " and did not stop cleanly:\nit crashed.\n");
            }

            /// <summary>What `mctl hub stop` writes first.</summary>
            public void UserStops(DateTime when)
            {
                File.WriteAllText(At("hub-stop.txt"), "then\n");
                File.SetLastWriteTimeUtc(At("hub-stop.txt"), when);
            }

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

        private static Thread Test(string name, Action<Place> body)
        {
            Thread thread = new Thread(delegate()
            {
                try
                {
                    using (Place place = new Place()) body(place);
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
            all.Add(Test("stopped, started by the user, and crashed before a look: it is started again", delegate(Place place)
            {
                place.UserStops(now.AddSeconds(-20));
                place.HasCrashed(now.AddSeconds(-10));
                place.Keeper.Start();
                place.Until("the hub is started", delegate { return place.Calls.Contains("hub start"); });
            }));
            all.Add(Test("crashed and then stopped: it is left alone", delegate(Place place)
            {
                place.HasCrashed(now.AddSeconds(-20));
                place.UserStops(now.AddSeconds(-10));
                place.Keeper.Start();
                place.Until("the stop is seen", delegate { return place.Logged.Contains("the hub was stopped"); });
                if (place.Calls.Contains("hub start")) throw new Exception("it was started");
            }));
            all.Add(Test("the user logs off, and Windows ends the hub: that is no crash", delegate(Place place)
            {
                using (Process hub = Process.Start(new ProcessStartInfo(node, "-e \"setInterval(() => {}, 1000)\"") { UseShellExecute = false, CreateNoWindow = true }))
                {
                    place.Runs(hub.Id);
                    place.Keeper.Start();
                    place.Until("the hub is looked after", delegate { return place.Logged.Contains("is looked after"); });
                    place.Keeper.Leave();
                    place.HasCrashed(now);
                    hub.Kill();
                    place.Until("its end is seen", delegate { return place.Logged.Contains("the hub ended"); });
                }
                // Without the logoff it would look after three seconds.
                string before = place.Calls;
                Thread.Sleep(5000);
                if (place.Calls != before) throw new Exception("it looked again: " + place.Calls);
            }));
            foreach (Thread one in all) one.Join();
            return failed == 0 ? 0 : 1;
        }
    }
}
