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

    /// <summary>Runs `mctl`, one command at a time.</summary>
    public sealed class Mctl
    {
        /// <summary>For a command that only asks. `mctl` has shorter limits of its own.</summary>
        public const int AnswerMs = 30000;
        /// <summary>How long what was said may still be on its way when the program has ended.</summary>
        private const int OutputMs = 5000;

        /// <summary>The code when nobody has seen how it ended, or whether it began. Something that it has started can go on.</summary>
        public const int NoEnd = -1;

        private readonly string recorded;
        private readonly string script;
        private readonly Log log;
        private readonly object turn = new object();
        private string nodeOfBefore;

        /// <param name="recorded">The Node to take when it is there. "": none was written down.</param>
        /// <param name="script">The launcher of the installed m-control, or the index.js of a checkout.</param>
        public Mctl(string recorded, string script, Log log)
        {
            this.recorded = recorded;
            this.script = script;
            this.log = log;
        }

        /// <summary>Code NoEnd: it could not be run, and Errors says why.</summary>
        public Said Run(string arguments, int limitMs)
        {
            lock (turn)
            {
                Said said = new Said();
                said.Code = NoEnd;
                try
                {
                    RunNow(arguments, limitMs, said);
                }
                catch (Exception fault)
                {
                    said.Errors = "'mctl " + arguments + "' could not be run: " + fault.Message;
                }
                return said;
            }
        }

        private void RunNow(string arguments, int limitMs, Said said)
        {
            // Looked for each time: an update of Node can have moved it since.
            Node node = Node.Find(recorded, Environment.GetEnvironmentVariable("PATH"),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), File.Exists);
            if (node == null)
            {
                said.Errors = "there is no Node on this computer where m-control looks for it. With one installed, run: mctl autostart on";
                return;
            }
            if (node.File != nodeOfBefore)
                log.Write("Node " + FileVersionInfo.GetVersionInfo(node.File).ProductVersion + ", " + node.Which);
            nodeOfBefore = node.File;
            if (!File.Exists(script))
            {
                said.Errors = "mctl is not there any more. Install m-control again";
                return;
            }
            ProcessStartInfo how = new ProcessStartInfo(node.File, "\"" + script + "\" " + arguments);
            how.UseShellExecute = false;
            // Node is a program of the console. Without this, a black window flashes at each try.
            how.CreateNoWindow = true;
            // The folder that is current could hold the config of a project.
            how.WorkingDirectory = Path.GetDirectoryName(script);
            how.RedirectStandardOutput = true;
            how.RedirectStandardError = true;
            how.StandardOutputEncoding = new UTF8Encoding(false);
            how.StandardErrorEncoding = new UTF8Encoding(false);
            using (Process program = Process.Start(how))
            {
                // Both at once: a pipe that nobody reads gets full, and the program waits.
                Task<string> output = program.StandardOutput.ReadToEndAsync();
                Task<string> errors = program.StandardError.ReadToEndAsync();
                if (!program.WaitForExit(limitMs))
                {
                    program.Kill();
                    said.Errors = "'mctl " + arguments + "' did not end within " + limitMs / 1000 + " seconds";
                    return;
                }
                if (!Task.WaitAll(new Task[] { output, errors }, OutputMs))
                {
                    said.Errors = "what 'mctl " + arguments + "' said did not come to an end";
                    return;
                }
                said.Output = output.Result;
                said.Errors = errors.Result;
                said.Code = program.ExitCode;
            }
        }
    }

    public static class Hub
    {
        private const int AnswerMs = 3000;

        /// <summary>
        /// Asks `mctl` for the way to the page. It asks only a hub that has proven to be the one of this user, and without
        /// --demo never that of a demo. The code is in the file: it is on no command line, and it is not logged.
        /// A page that is signed in does not use it, so the hub gets no second device.
        /// </summary>
        public static Task<Way> Open(Mctl mctl)
        {
            return Task.Run(delegate { return OpenNow(mctl); });
        }

        private static Way OpenNow(Mctl mctl)
        {
            Way way = new Way();
            Said said = mctl.Run("hub open --no-browser", Mctl.AnswerMs);
            if (said.Code != 0)
            {
                way.WhyNot = Clean.FirstLine(said.Errors);
                return way;
            }
            try
            {
                string file = said.Output.Trim();
                way.Hub = Addresses.HubIn(File.ReadAllText(file));
                if (way.Hub == null) way.WhyNot = "the file of 'mctl hub open' leads to no hub";
                else way.File = file;
            }
            catch (Exception fault)
            {
                // The window tries again, and the log has the reason.
                way.WhyNot = "the file of 'mctl hub open' could not be read: " + fault.Message;
            }
            return way;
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
