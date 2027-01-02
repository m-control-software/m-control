// Looks after the hub: starts it after the logon, and again after a crash. What it decides is in Rules.cs (Care). It asks
// `mctl` only when something has happened, so at rest it waits for the end of a process and does nothing else.

using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace MControl.Kiosk
{
    public sealed class Keeper
    {
        /// <summary>After the end of a hub: an update starts the next one by itself, and `mctl hub stop` still writes.</summary>
        private const int AfterEndMs = 3000;
        private const int LookAtRecordMs = 10000;
        /// <summary>For as long as Windows takes to end everything when the user logs off.</summary>
        private const int LeavingMs = 60000;
        private const int StartMs = 60000;

        private readonly int startMs;
        private readonly Mctl mctl;
        private readonly string record;
        /// <summary>`mctl hub stop` writes it. An older `mctl` does not, and then `hub status` alone has to say it.</summary>
        private readonly string stop;
        private readonly Log log;
        private readonly Care care;
        private readonly ManualResetEvent ending = new ManualResetEvent(false);
        private volatile bool isStarting;
        private long leavingUntil;
        private string said;

        /// <param name="record">hub.json. Only whether it has changed counts here: `mctl` knows what it says.</param>
        /// <param name="startsHub">False after an update: when none runs then, the user has wanted it so.</param>
        public Keeper(Mctl mctl, string record, Log log, bool startsHub, int startMs = StartMs)
        {
            this.mctl = mctl;
            this.startMs = startMs;
            this.record = record;
            stop = Path.Combine(Path.GetDirectoryName(record), "hub-stop.txt");
            this.log = log;
            care = new Care(startsHub, StopNow(), DateTime.UtcNow);
            isStarting = startsHub;
        }

        /// <summary>The first start is on its way, so the window need not say that no hub runs.</summary>
        public bool IsStarting { get { return isStarting; } }

        public void Start()
        {
            Thread thread = new Thread(delegate()
            {
                try
                {
                    while (!ending.WaitOne(0)) LookOnce();
                }
                catch (Exception fault)
                {
                    log.Fault("THE HUB IS NOT LOOKED AFTER ANY MORE", fault);
                }
                isStarting = false;
            });
            thread.IsBackground = true;
            thread.Name = "hub";
            thread.Start();
        }

        /// <summary>The hub goes on.</summary>
        public void End()
        {
            ending.Set();
        }

        /// <summary>The user logs off, or Windows shuts down.</summary>
        public void Leave()
        {
            Interlocked.Exchange(ref leavingUntil, DateTime.UtcNow.AddMilliseconds(LeavingMs).Ticks);
        }

        private void LookOnce()
        {
            // Before the question, so that no change is missed.
            string before = RecordNow();
            DateTime stopBefore = StopNow();
            HubState hub = HubNow();
            Next next = care.After(hub, stopBefore, StopNow(), DateTime.UtcNow);
            if (care.Line != said) Write(care.Line);
            if (next != Next.Start) isStarting = false;
            switch (next)
            {
                case Next.Watch:
                    WaitForEnd(hub.Process, before);
                    break;
                case Next.Start:
                    if (ending.WaitOne(care.PauseMs)) return;
                    if (care.PauseMs > 0)
                    {
                        before = RecordNow();
                        hub = HubNow();
                    }
                    if (!care.MayStart(hub, StopNow()))
                    {
                        Write(care.Line);
                        WaitForRecord(before, care.LookAgainMs);
                        return;
                    }
                    Said answer = mctl.Run("hub start", startMs);
                    care.StartIsOver(DateTime.UtcNow, answer.Code != Mctl.NoEnd);
                    if (answer.Code != 0) log.Write("the hub did not start: " + Clean.FirstLine(answer.Errors));
                    break;
                default:
                    // Nobody tells when a hub that hangs is ended, or when another program makes room.
                    WaitForRecord(before, care.LookAgainMs);
                    break;
            }
        }

        private sealed class EndOfProcess : WaitHandle
        {
            public EndOfProcess(Process process)
            {
                SafeWaitHandle = new SafeWaitHandle(process.Handle, false);
            }
        }

        private void WaitForEnd(int id, string before)
        {
            string code = "unknown";
            try
            {
                using (Process hub = Process.GetProcessById(id))
                using (EndOfProcess ended = new EndOfProcess(hub))
                {
                    if (WaitHandle.WaitAny(new WaitHandle[] { ending, ended }) == 0) return;
                    code = hub.ExitCode.ToString();
                }
            }
            catch (ArgumentException)
            {
                // It has ended meanwhile.
            }
            catch (InvalidOperationException)
            {
                // The same, or Windows does not tell its code.
            }
            catch (Win32Exception)
            {
                // A hub of an administrator, whose end nobody tells this program.
                log.Write("this program may not wait for the end of that hub");
                WaitForRecord(before, int.MaxValue);
                return;
            }
            log.Write("the hub ended, with the code " + code);
            said = null;
            ending.WaitOne(AfterEndMs);
            while (DateTime.UtcNow.Ticks < Interlocked.Read(ref leavingUntil) && !ending.WaitOne(1000)) { }
        }

        private void WaitForRecord(string before, int limitMs)
        {
            for (long waited = 0; waited < limitMs && RecordNow() == before; waited += LookAtRecordMs)
                if (ending.WaitOne((int)Math.Min(LookAtRecordMs, limitMs - waited))) return;
        }

        private void Write(string line)
        {
            log.Write(line);
            said = line;
        }

        private HubState HubNow()
        {
            return HubState.Of(mctl.Run("hub status", Mctl.AnswerMs));
        }

        private string RecordNow()
        {
            FileInfo now = new FileInfo(record);
            return now.Exists ? now.LastWriteTimeUtc.Ticks + " " + now.Length : "none";
        }

        private DateTime StopNow()
        {
            FileInfo now = new FileInfo(stop);
            return now.Exists ? now.LastWriteTimeUtc : DateTime.MinValue;
        }
    }
}
