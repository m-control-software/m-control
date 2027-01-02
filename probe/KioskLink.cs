// Temporary, for the trial of B-142: compiled into a copy of the window of B-108, which then does what its input says.
using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace MControl.Kiosk
{
    public static class ProbeLink
    {
        [DllImport("user32.dll")] private static extern bool AllowSetForegroundWindow(uint pid);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr h);
        public static void Start(Window window)
        {
            Thread t = new Thread(delegate()
            {
                string line;
                while ((line = Console.ReadLine()) != null)
                {
                    string[] w = line.Split('|');
                    if (w[0] == "end") { window.BeginInvoke(new Action(window.Close)); return; }
                    bool did = (bool)window.Invoke(new Func<bool>(delegate
                    {
                        return w[0] == "allow" ? AllowSetForegroundWindow(0xFFFFFFFF) : SetForegroundWindow(new IntPtr(long.Parse(w[1])));
                    }));
                    Console.WriteLine(w[0] + " " + did);
                }
            });
            t.IsBackground = true;
            t.Start();
        }
    }
}
