// How the window reaches the hub: through `mctl`, which knows whether a program is the hub of this user, and
// through the address of the page. It knows nothing else of the hub.

using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Text;
using System.Threading.Tasks;

namespace MControl.Kiosk
{
    /// <summary>What `mctl hub open --no-browser` gave.</summary>
    public sealed class Way
    {
        /// <summary>The file that leads to the page and signs it in. null: there is no way, and WhyNot says it.</summary>
        public string File;
        /// <summary>Such as http://127.0.0.1:29640.</summary>
        public string Hub;
        public string WhyNot;
    }

    public static class Hub
    {
        private const int MctlMs = 30000;
        private const int AnswerMs = 3000;

        /// <summary>
        /// Asks `mctl` for the way to the page. It asks only a hub that has proven to be the one of this user, and without
        /// --demo never that of a demo. The code is in the file: it is on no command line, and it is not logged.
        /// A page that is signed in does not use it, so the hub gets no second device.
        /// </summary>
        public static Task<Way> Open(string node, string mctl)
        {
            return Task.Run(delegate { return OpenNow(node, mctl); });
        }

        private static Way OpenNow(string node, string mctl)
        {
            Way way = new Way();
            try
            {
                ProcessStartInfo how = new ProcessStartInfo(node, "\"" + mctl + "\" hub open --no-browser");
                how.UseShellExecute = false;
                // Node is a program of the console. Without this, a black window flashes at each try.
                how.CreateNoWindow = true;
                how.RedirectStandardOutput = true;
                how.RedirectStandardError = true;
                how.StandardOutputEncoding = new UTF8Encoding(false);
                how.StandardErrorEncoding = new UTF8Encoding(false);
                using (Process program = Process.Start(how))
                {
                    // Both at once: a pipe that nobody reads gets full, and the program waits.
                    Task<string> output = program.StandardOutput.ReadToEndAsync();
                    Task<string> errors = program.StandardError.ReadToEndAsync();
                    if (!program.WaitForExit(MctlMs))
                    {
                        program.Kill();
                        way.WhyNot = "'mctl hub open' did not end within " + MctlMs / 1000 + " seconds";
                        return way;
                    }
                    if (program.ExitCode != 0)
                    {
                        way.WhyNot = Clean.FirstLine(errors.Result);
                        return way;
                    }
                    string file = output.Result.Trim();
                    way.Hub = Addresses.HubIn(File.ReadAllText(file));
                    if (way.Hub == null) way.WhyNot = "the file of 'mctl hub open' leads to no hub";
                    else way.File = file;
                    return way;
                }
            }
            catch (Exception fault)
            {
                // No Node, or no file. The window tries again, and the log has the reason.
                way.File = null;
                way.WhyNot = "'mctl hub open' could not be used: " + fault.Message;
                return way;
            }
        }

        /// <summary>
        /// Which page the hub has now: the mark of its content, which changes with every version. null: nobody answers.
        /// Another program could answer there, so nothing is shown because of it before `mctl` was asked again.
        /// </summary>
        public static Task<string> PageMark(string hub)
        {
            return Task.Run(delegate { return PageMarkNow(hub); });
        }

        private static string PageMarkNow(string hub)
        {
            try
            {
                HttpWebRequest request = (HttpWebRequest)WebRequest.Create(hub + "/");
                request.Method = "HEAD";
                // A company's proxy must not be asked for this computer.
                request.Proxy = null;
                request.Timeout = AnswerMs;
                request.AllowAutoRedirect = false;
                request.KeepAlive = false;
                using (HttpWebResponse answer = (HttpWebResponse)request.GetResponse())
                    return answer.Headers["ETag"] ?? "";
            }
            catch (WebException fault)
            {
                // A hub that answers with an error is there.
                if (fault.Response == null) return null;
                fault.Response.Close();
                return "";
            }
        }
    }
}
