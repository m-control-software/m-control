// What only Windows knows: its screens, the window in the foreground, and how a window is placed.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;

namespace MControl.Kiosk
{
    public static class Native
    {
        [StructLayout(LayoutKind.Sequential)]
        private struct RECT { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct MONITORINFOEX
        {
            public int cbSize;
            public RECT rcMonitor;
            public RECT rcWork;
            public uint dwFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string szDevice;
        }

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct DISPLAY_DEVICE
        {
            public int cb;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string DeviceName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceString;
            public uint StateFlags;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceID;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string DeviceKey;
        }

        private delegate bool MonitorEnumProc(IntPtr monitor, IntPtr hdc, ref RECT rect, IntPtr data);
        public delegate void WinEventProc(IntPtr hook, uint what, IntPtr window, int thing, int child, uint thread, uint time);

        [DllImport("user32.dll")]
        private static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr clip, MonitorEnumProc proc, IntPtr data);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFOEX info);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool EnumDisplayDevices(string device, uint index, ref DISPLAY_DEVICE found, uint flags);

        [DllImport("shcore.dll")]
        private static extern int GetDpiForMonitor(IntPtr monitor, int kind, out uint dpiX, out uint dpiY);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

        [DllImport("user32.dll")]
        public static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        public static extern bool SetForegroundWindow(IntPtr window);

        [DllImport("user32.dll")]
        public static extern IntPtr SetWinEventHook(uint first, uint last, IntPtr module, WinEventProc proc, uint process, uint thread, uint flags);

        [DllImport("user32.dll")]
        public static extern bool UnhookWinEvent(IntPtr hook);

        [DllImport("wtsapi32.dll")]
        public static extern bool WTSRegisterSessionNotification(IntPtr window, int flags);

        private const uint MONITORINFOF_PRIMARY = 1;
        private const uint EDD_GET_DEVICE_INTERFACE_NAME = 1;
        private const uint DISPLAY_DEVICE_ACTIVE = 1;
        private const uint SWP_NOSIZE = 0x0001, SWP_NOMOVE = 0x0002, SWP_NOACTIVATE = 0x0010;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        public const uint EVENT_SYSTEM_FOREGROUND = 3;

        /// <summary>Every screen that is attached now, in real pixels: the manifest says that this program knows the scaling.</summary>
        public static List<Screen> Screens()
        {
            List<Screen> all = new List<Screen>();
            // Kept in a variable so that it lives as long as Windows calls it.
            MonitorEnumProc each = delegate(IntPtr monitor, IntPtr hdc, ref RECT rect, IntPtr data)
            {
                MONITORINFOEX info = new MONITORINFOEX();
                info.cbSize = Marshal.SizeOf(typeof(MONITORINFOEX));
                if (!GetMonitorInfo(monitor, ref info)) return true;
                uint dpi, unused;
                if (GetDpiForMonitor(monitor, 0, out dpi, out unused) != 0 || dpi == 0) dpi = 96;
                Screen one = new Screen();
                one.Name = info.szDevice;
                one.Models = ModelsOf(info.szDevice);
                one.X = info.rcMonitor.Left;
                one.Y = info.rcMonitor.Top;
                one.Width = info.rcMonitor.Right - info.rcMonitor.Left;
                one.Height = info.rcMonitor.Bottom - info.rcMonitor.Top;
                one.Primary = (info.dwFlags & MONITORINFOF_PRIMARY) != 0;
                one.ScalePercent = (int)Math.Round(dpi * 100.0 / 96.0);
                all.Add(one);
                return true;
            };
            EnumDisplayMonitors(IntPtr.Zero, IntPtr.Zero, each, IntPtr.Zero);
            GC.KeepAlive(each);
            return all;
        }

        // Windows names a monitor like \\?\DISPLAY#CRXED00#5&1a2b3c&0&UID4358#{...}. The part after DISPLAY# is
        // the model. The next one is this unit and its socket: it is not needed, so it is not even kept.
        // Two monitors that show the same picture are one screen with two monitors.
        private static List<string> ModelsOf(string screen)
        {
            List<string> active = new List<string>();
            List<string> all = new List<string>();
            for (uint i = 0; ; i++)
            {
                DISPLAY_DEVICE found = new DISPLAY_DEVICE();
                found.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
                if (!EnumDisplayDevices(screen, i, ref found, EDD_GET_DEVICE_INTERFACE_NAME)) break;
                string[] parts = (found.DeviceID ?? "").Split('#');
                if (parts.Length < 2) continue;
                all.Add(parts[1]);
                if ((found.StateFlags & DISPLAY_DEVICE_ACTIVE) != 0) active.Add(parts[1]);
            }
            // Windows also lists a monitor that was there before. Without one that it calls active, the first counts.
            return active.Count > 0 || all.Count == 0 ? active : all.GetRange(0, 1);
        }

        /// <summary>The process that a window belongs to. 0: the window is gone.</summary>
        public static uint ProcessOf(IntPtr window)
        {
            uint process;
            GetWindowThreadProcessId(window, out process);
            return process;
        }

        /// <summary>The name of a program, without its folder and without a title: both can say too much.</summary>
        public static string NameOf(uint process)
        {
            try
            {
                using (Process one = Process.GetProcessById((int)process)) return one.ProcessName;
            }
            catch (Exception)
            {
                // It has ended, or belongs to somebody else. The log can do without its name.
                return "a program without a name";
            }
        }

        /// <summary>Above every other window on its screen, without taking the keyboard.</summary>
        public static void PutOnTop(IntPtr window)
        {
            SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    }
}
