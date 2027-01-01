// What runs for as long as the user is logged on. The hub comes first, and does not need the window: somebody without a second
// screen, without WebView2 or without the wish for a window has the hub all the same.

using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

namespace MControl.Kiosk
{
    public sealed class Host
    {
        private readonly Options options;
        private readonly string folder;
        private readonly Log log;
        private readonly Mctl mctl;
        /// <summary>null: started from a checkout, where nobody looks after the hub.</summary>
        private readonly Keeper keeper;
        private int exitCode = 0;

        public Host(Options options, string folder, Log log)
        {
            this.options = options;
            this.folder = folder;
            this.log = log;
            if (options.IsOfCheckout)
            {
                mctl = new Mctl(options.Node, options.Mctl, log);
                return;
            }
            // The launcher, whose path no update changes. This folder is beside it.
            string home = Path.GetDirectoryName(folder);
            mctl = new Mctl(RecordedNode(), Path.Combine(home, "mctl.js"), log);
            string state = Environment.GetEnvironmentVariable("M_CONTROL_STATE_DIR");
            if (string.IsNullOrEmpty(state)) state = Path.Combine(home, "state");
            keeper = new Keeper(mctl, Path.Combine(state, "hub.json"), log, !options.AfterSwitch);
        }

        /// <summary>The Node that the installer or `mctl autostart on` ran with. "": nobody wrote it down.</summary>
        private string RecordedNode()
        {
            string file = Path.Combine(folder, "node.txt");
            return File.Exists(file) ? File.ReadAllText(file).Trim() : "";
        }

        /// <summary>Which screen the user wants: the option of somebody who starts it by hand, or the config.</summary>
        public static Wish WishOf(Options options, string folder)
        {
            if (options.IsOfCheckout || options.Screen != null) return Wish.ByHand(options.Screen);
            string config = Path.Combine(Path.GetDirectoryName(folder), "config.json");
            try
            {
                return Wish.InConfig(File.Exists(config) ? File.ReadAllText(config) : null);
            }
            catch (Exception fault)
            {
                if (!(fault is IOException || fault is UnauthorizedAccessException)) throw;
                return Wish.Wrong("the config cannot be read");
            }
        }

        public int Run(WaitHandle stop, WaitHandle again)
        {
            log.Write("started" + (options.IsOfCheckout ? " from a checkout" : options.AfterSwitch ? " after an update" : ""));
            // No box of Windows Forms over the board: a fault goes into the log, and the program goes on.
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += delegate(object sender, ThreadExceptionEventArgs e) { log.Fault("a fault", e.Exception); };
            Application.EnableVisualStyles();
            SynchronizationContext loop = new WindowsFormsSynchronizationContext();
            SynchronizationContext.SetSynchronizationContext(loop);
            RegisteredWaitHandle stopping = ThreadPool.RegisterWaitForSingleObject(
                stop, delegate { loop.Post(delegate { End("it was asked to"); }, null); }, null, Timeout.Infinite, true);
            RegisteredWaitHandle showing = ThreadPool.RegisterWaitForSingleObject(
                again, delegate { loop.Post(delegate { ShowWindow(); }, null); }, null, Timeout.Infinite, false);
            if (keeper != null)
            {
                // Windows ends the hub too when the user logs off, and that is no crash.
                SystemEvents.SessionEnding += delegate { keeper.Leave(); };
                keeper.Start();
            }
            loop.Post(delegate { ShowWindow(); }, null);
            Application.Run();
            stopping.Unregister(null);
            showing.Unregister(null);
            if (keeper != null) keeper.End();
            using (Process own = Process.GetCurrentProcess())
                log.Write("ended. It used " + (long)own.TotalProcessorTime.TotalMilliseconds + " ms of the processor in "
                    + (long)(DateTime.Now - own.StartTime).TotalMinutes + " min");
            return exitCode;
        }

#if NO_WINDOW
        private void ShowWindow()
        {
            log.Write("there is no window: it was made without one, because the WebView2 SDK is not here");
        }

        private void End(string why)
        {
            log.Write("it ends, because " + why);
            Application.ExitThread();
        }
#else
        private Window window;
        private bool isEnding;

        /// <summary>At the start, and when the program is started once more: the config can have changed, or the window was closed.</summary>
        private void ShowWindow()
        {
            Wish wish = WishOf(options, folder);
            if (wish.NoWindow != null)
            {
                log.Write("there is no window: " + wish.NoWindow);
                if (window != null) window.Close();
                return;
            }
            try
            {
                if (window == null) MakeWindow(wish);
                else window.Cover(wish);
            }
            catch (Exception fault)
            {
                // Such as a DLL of WebView2 that is missing. The hub is looked after all the same.
                log.Fault("THE WINDOW FAILED", fault);
                if (keeper != null) return;
                exitCode = 1;
                Application.ExitThread();
            }
        }

        // On its own, so that a missing DLL is found in here and not before the hub is started.
        [MethodImpl(MethodImplOptions.NoInlining)]
        private void MakeWindow(Wish wish)
        {
            Window made = new Window(wish, mctl, IsHubComing, folder, log);
            made.FormClosed += delegate(object sender, FormClosedEventArgs e)
            {
                window = null;
                if (e.CloseReason == CloseReason.WindowsShutDown) return;
                // From a checkout there is nothing else to stay for.
                if (keeper == null || isEnding) Application.ExitThread();
                else log.Write("the hub is looked after without a window. It comes back at the next logon, or when this program is started again");
            };
            window = made;
        }

        private bool IsHubComing()
        {
            return keeper != null && keeper.IsStarting;
        }

        private void End(string why)
        {
            log.Write("it ends, because " + why);
            isEnding = true;
            if (window != null) window.Close();
            Application.ExitThread();
        }
#endif
    }
}
