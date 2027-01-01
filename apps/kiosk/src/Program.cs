// m-control-window.exe looks after the hub for as long as the user is logged on, and shows the dashboard on a screen of its own,
// such as the Xeneon Edge, that can be touched while the user types somewhere else. README.md says how it is built and
// started, AGENTS.md what to know before changing it.
//
// C# 5 for .NET Framework 4.8: the compiler that is a part of Windows knows nothing newer (ADR-0020).

using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text;
using System.Threading;

// The Task Manager shows it in the list of what starts at logon.
[assembly: AssemblyTitle("m-control: the hub and its window")]
[assembly: AssemblyProduct("m-control")]
[assembly: AssemblyVersion("1.0.0.0")]
// Without it, .NET behaves as it did in 2010.
[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

namespace MControl.Kiosk
{
    public static class Program
    {
        private const int EndMs = 10000;

        /// <summary>0: fine. 1: it could not do what it was asked for. 2: the options are wrong, or the config is.</summary>
        [STAThread]
        public static int Main(string[] args)
        {
            // Everything of it is here: the DLLs of WebView2, the log, and what WebView2 keeps.
            string folder = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
            Log log = new Log(Path.Combine(folder, "window.log"), 1024 * 1024);
            Options options;
            try
            {
                options = Options.Parse(args);
            }
            catch (UsageException wrong)
            {
                log.Write("not started: " + Clean.FirstLine(wrong.Message));
                Console.Error.WriteLine(wrong.Message);
                return 2;
            }
            if (options.Check) return Check(options, folder);

            string name = @"Local\m-control-window-" + Hash(folder.ToLowerInvariant());
            using (Mutex running = new Mutex(false, name))
            using (EventWaitHandle stop = new EventWaitHandle(false, EventResetMode.ManualReset, name + "-stop"))
            using (EventWaitHandle again = new EventWaitHandle(false, EventResetMode.AutoReset, name + "-again"))
            {
                if (options.Stop) return Stop(running, stop);
                if (!Take(running, 0))
                {
                    // The first one looks at the config again, and shows a window that was closed.
                    again.Set();
                    log.Write("not started: it runs already");
                    return 0;
                }
                stop.Reset();
                again.Reset();
                try
                {
                    return new Host(options, folder, log).Run(stop, again);
                }
                catch (Exception fault)
                {
                    log.Fault("IT FAILED", fault);
                    return 1;
                }
                finally
                {
                    running.ReleaseMutex();
                }
            }
        }

        // Shows nothing. So CI can run it, `mctl` can ask it, and a user can find out why there is no window.
        private static int Check(Options options, string folder)
        {
            List<Screen> screens = Native.Screens();
            foreach (Screen one in screens) Console.WriteLine("  " + one);
            Wish wish = Host.WishOf(options, folder);
            ScreenChoice choice = ScreenChoice.Choose(screens, wish);
#if NO_WINDOW
            if (wish.NoWindow == null)
            {
                Console.WriteLine("No window: this program was made without one, because the WebView2 SDK is not here. "
                    + "To have one: scripts\\install.ps1 -Window yes");
                return 1;
            }
#endif
            Console.WriteLine(choice.Screen == null
                ? "No window: " + choice.WhyNot + "."
                : "The window covers " + choice.Screen.Name + ", " + choice.Screen.Width + "x" + choice.Screen.Height + ".");
            return wish.IsWrong ? 2 : choice.Screen == null ? 1 : 0;
        }

        /// <summary>Ends the one that runs, and says whether there was one: the installer starts the next one only then.</summary>
        private static int Stop(Mutex running, EventWaitHandle stop)
        {
            bool isAlone = Take(running, 0);
            if (!isAlone)
            {
                stop.Set();
                if (!Take(running, EndMs)) return 1;
            }
            running.ReleaseMutex();
            Console.WriteLine(isAlone ? "none runs" : "ended");
            return 0;
        }

        private static bool Take(Mutex running, int ms)
        {
            try
            {
                return running.WaitOne(ms);
            }
            catch (AbandonedMutexException)
            {
                // The one before was ended by force. It is ours now.
                return true;
            }
        }

        private static string Hash(string text)
        {
            using (SHA256 made = SHA256.Create())
                return BitConverter.ToString(made.ComputeHash(Encoding.UTF8.GetBytes(text)), 0, 8).Replace("-", "");
        }
    }
}
