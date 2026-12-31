// TRIAL of B-108. Deleted after the owner has chosen a way: nothing here is the product.
//
// What the PowerShell scripts of the trials cannot do themselves: ask Windows for its
// monitors with their model ids, and read or change a window. C# 5 only, so that both
// Add-Type of Windows PowerShell 5.1 and the csc.exe of .NET Framework 4.8 compile it.
// It was written on Linux and has never been compiled: an error of the compiler is a
// result of the trial too. Please paste it.

using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

namespace MControlTrial
{
    /// <summary>One monitor, as Windows describes it.</summary>
    public sealed class Display
    {
        /// <summary>The name that Windows gives it for now, such as \\.\DISPLAY2. It changes with the cable.</summary>
        public string Name;
        /// <summary>The id of the model, such as CRXED00. It is the same for every Xeneon Edge.</summary>
        public string Model;
        public int X, Y, Width, Height;
        public bool Primary;
        public int ScalePercent;

        public override string ToString()
        {
            return string.Format("{0}  {1}x{2} at {3},{4}  scale {5}%  model [{6}]{7}",
                Name, Width, Height, X, Y, ScalePercent, Model, Primary ? "  PRIMARY" : "");
        }
    }

    public static class TrialNative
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

        [DllImport("user32.dll")]
        private static extern bool EnumDisplayMonitors(IntPtr hdc, IntPtr clip, MonitorEnumProc proc, IntPtr data);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool GetMonitorInfo(IntPtr monitor, ref MONITORINFOEX info);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern bool EnumDisplayDevices(string device, uint index, ref DISPLAY_DEVICE found, uint flags);

        [DllImport("shcore.dll")]
        private static extern int GetDpiForMonitor(IntPtr monitor, int kind, out uint dpiX, out uint dpiY);

        // Windows 10 1607 and newer. Without it, a program that is not aware of the scaling gets
        // sizes that Windows has already divided, and a window lands beside its monitor.
        [DllImport("user32.dll")]
        private static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr window);

        [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")]
        private static extern IntPtr GetWindowLongPtr(IntPtr window, int index);

        [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")]
        private static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);

        [DllImport("user32.dll")]
        private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, uint flags);

        private const uint MONITORINFOF_PRIMARY = 1;
        private const uint EDD_GET_DEVICE_INTERFACE_NAME = 1;
        private const int GWL_EXSTYLE = -20;
        private const uint SWP_NOZORDER = 0x0004, SWP_NOACTIVATE = 0x0010;
        private static readonly IntPtr PER_MONITOR_AWARE_V2 = new IntPtr(-4);

        /// <summary>The extended style that keeps a click from making a window the active one.</summary>
        public const long WS_EX_NOACTIVATE = 0x08000000L;

        /// <summary>From here on, this thread gets the real pixels of every monitor.</summary>
        public static void SeeRealPixels()
        {
            SetThreadDpiAwarenessContext(PER_MONITOR_AWARE_V2);
        }

        /// <summary>Every monitor that is attached now, in real pixels.</summary>
        public static List<Display> Displays()
        {
            SeeRealPixels();
            List<Display> all = new List<Display>();
            // Kept in a variable so that it lives as long as Windows calls it.
            MonitorEnumProc each = delegate(IntPtr monitor, IntPtr hdc, ref RECT rect, IntPtr data)
            {
                MONITORINFOEX info = new MONITORINFOEX();
                info.cbSize = Marshal.SizeOf(typeof(MONITORINFOEX));
                if (!GetMonitorInfo(monitor, ref info)) return true;
                uint dpi, unused;
                if (GetDpiForMonitor(monitor, 0, out dpi, out unused) != 0 || dpi == 0) dpi = 96;
                Display one = new Display();
                one.Name = info.szDevice;
                one.Model = ModelOf(info.szDevice);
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

        // Windows names a monitor like \\?\DISPLAY#CRXED00#5&1a2b3c&0&UID4358#{...}. The part
        // after DISPLAY# is the model. The part after that is this one unit and its socket: it is
        // not needed, so it is not shown, and nobody pastes it anywhere.
        private static string ModelOf(string name)
        {
            DISPLAY_DEVICE found = new DISPLAY_DEVICE();
            found.cb = Marshal.SizeOf(typeof(DISPLAY_DEVICE));
            if (!EnumDisplayDevices(name, 0, ref found, EDD_GET_DEVICE_INTERFACE_NAME)) return "";
            string[] parts = (found.DeviceID ?? "").Split('#');
            return parts.Length > 1 ? parts[1] : "";
        }

        /// <summary>The window that has the keyboard now.</summary>
        public static IntPtr Foreground()
        {
            return GetForegroundWindow();
        }

        /// <summary>Asks Windows to give the keyboard to a window. False: Windows refused.</summary>
        public static bool GiveForeground(IntPtr window)
        {
            return SetForegroundWindow(window) && GetForegroundWindow() == window;
        }

        public static long ExStyleOf(IntPtr window)
        {
            return GetWindowLongPtr(window, GWL_EXSTYLE).ToInt64();
        }

        /// <summary>Sets the extended style of a window, also one of another program, and reads it back.</summary>
        public static long SetExStyle(IntPtr window, long style)
        {
            SetWindowLongPtr(window, GWL_EXSTYLE, new IntPtr(style));
            return ExStyleOf(window);
        }

        /// <summary>Moves a window without giving it the keyboard.</summary>
        public static bool Move(IntPtr window, int x, int y, int width, int height)
        {
            SeeRealPixels();
            return SetWindowPos(window, IntPtr.Zero, x, y, width, height, SWP_NOZORDER | SWP_NOACTIVATE);
        }
    }
}
