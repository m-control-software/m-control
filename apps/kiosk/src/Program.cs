// m-control-window.exe: the dashboard on a screen of its own, such as the Xeneon Edge, that can be touched while the
// user types somewhere else. README.md says how it is built and started, AGENTS.md what to know before changing it.
//
// C# 5 for .NET Framework 4.8: the compiler that is a part of Windows knows nothing newer (ADR-0020).

using System;
using System.IO;
using System.Reflection;
using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("m-control window")]
[assembly: AssemblyProduct("m-control")]
[assembly: AssemblyVersion("1.0.0.0")]
// Without it, .NET behaves as it did in 2010.
[assembly: TargetFramework(".NETFramework,Version=v4.8", FrameworkDisplayName = ".NET Framework 4.8")]

namespace MControl.Kiosk
{
    public static class Program
    {
        private const int EndMs = 10000;

        /// <summary>0: fine. 1: it could not do what it was asked for. 2: the options are wrong.</summary>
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
            if (options.Check) return Check(options);

            string name = @"Local\m-control-window-" + Hash(folder.ToLowerInvariant());
            using (Mutex running = new Mutex(false, name))
            using (EventWaitHandle stop = new EventWaitHandle(false, EventResetMode.ManualReset, name + "-stop"))
            {
                if (options.Stop) return Stop(running, stop);
                if (!Take(running, 0))
                {
                    log.Write("not started: the window runs already");
                    return 0;
                }
                stop.Reset();
                try
                {
                    return Run(options, folder, log, stop);
                }
                finally
                {
                    running.ReleaseMutex();
                }
            }
        }

        private static int Run(Options options, string folder, Log log, EventWaitHandle stop)
        {
            try
            {
                // No box of Windows Forms over the board: a fault goes into the log, and the window goes on.
                Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
                Application.ThreadException += delegate(object sender, ThreadExceptionEventArgs e) { log.Fault("a fault", e.Exception); };
                Application.EnableVisualStyles();
                using (Window window = new Window(options, folder, log))
                {
                    RegisteredWaitHandle waiting = ThreadPool.RegisterWaitForSingleObject(
                        stop, delegate { window.End("it was asked to"); }, null, Timeout.Infinite, true);
                    Application.Run(window);
                    waiting.Unregister(null);
                }
                return 0;
            }
            catch (Exception fault)
            {
                log.Fault("THE WINDOW FAILED", fault);
                return 1;
            }
        }

        // Shows nothing. So CI can run it, and a user can find out why there is no window.
        private static int Check(Options options)
        {
            foreach (Screen one in Native.Screens()) Console.WriteLine("  " + one);
            ScreenChoice choice = ScreenChoice.Choose(Native.Screens(), options.Screen);
            Console.WriteLine(choice.Screen == null
                ? "No window: " + choice.WhyNot + "."
                : "The window would cover " + choice.Screen.Name + ".");
            return choice.Screen == null ? 1 : 0;
        }

        private static int Stop(Mutex running, EventWaitHandle stop)
        {
            stop.Set();
            if (!Take(running, EndMs)) return 1;
            running.ReleaseMutex();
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
