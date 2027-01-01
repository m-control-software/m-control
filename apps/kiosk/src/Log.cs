using System;
using System.IO;
using System.Text;

namespace MControl.Kiosk
{
    /// <summary>The log of the window. People paste it, so Clean takes out every path, the name of the user and the code.</summary>
    public sealed class Log
    {
        private const long MaxBytes = 1024 * 1024;
        private readonly string file;
        private readonly object turn = new object();

        public Log(string file)
        {
            this.file = file;
        }

        public void Write(string line)
        {
            line = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss.fff") + " " + Clean.Line(line, Environment.UserName);
            lock (turn)
            {
                try
                {
                    FileInfo now = new FileInfo(file);
                    if (now.Exists && now.Length > MaxBytes)
                    {
                        File.Delete(file + ".1");
                        File.Move(file, file + ".1");
                    }
                    File.AppendAllText(file, line + Environment.NewLine, new UTF8Encoding(false));
                }
                catch (IOException)
                {
                    // Somebody reads it, or the disk is full. The window is worth more than a line.
                }
                catch (UnauthorizedAccessException)
                {
                    // The same.
                }
            }
        }

        /// <summary>A fault, by its kind and its message. No stack: it has the folders of whoever compiled it.</summary>
        public void Fault(string what, Exception fault)
        {
            Write(what + ": " + fault.GetType().Name + " 0x" + fault.HResult.ToString("X8") + " " + fault.Message);
        }
    }
}
