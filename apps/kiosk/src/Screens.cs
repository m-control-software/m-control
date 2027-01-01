// Which screen the window is for. Nothing here asks Windows, so the tests in ../test/RulesTests.cs give
// it screens that no computer has. Native.cs reads the real ones.

using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

namespace MControl.Kiosk
{
    /// <summary>One picture that Windows draws, and the monitors that show it.</summary>
    public sealed class Screen
    {
        /// <summary>The name of Windows for now, such as \\.\DISPLAY2. It changes with the cable and the order.</summary>
        public string Name = "";
        /// <summary>The ids of the models that show it, such as CRXED00. More than one when they show the same picture.</summary>
        public List<string> Models = new List<string>();
        public int X, Y, Width, Height;
        public bool Primary;
        public int ScalePercent = 100;

        public override string ToString()
        {
            return string.Format("{0}  {1}x{2} at {3},{4}  scale {5}%  model [{6}]{7}",
                Name, Width, Height, X, Y, ScalePercent, string.Join(", ", Models), Primary ? "  PRIMARY" : "");
        }
    }

    /// <summary>Which screen the user wants the window on.</summary>
    public sealed class Wish
    {
        /// <summary>What is taken when the user names no screen: the Xeneon Edge, by the id that each of them has. It is only a default.</summary>
        public const string Default = "CRXED00";
        /// <summary>What the config says for no window at all.</summary>
        public const string None = "none";
        private const string InFile = "name another one in the config: \"window\": { \"screen\": \"<model>\" }";

        /// <summary>The id of a model or, by hand only, the name of a screen. null: none was named.</summary>
        public string Screen;
        /// <summary>Why there shall be no window on any screen. null: there may be one.</summary>
        public string NoWindow;
        /// <summary>The config says something that cannot be.</summary>
        public bool IsWrong;
        /// <summary>
        /// The window lies over everything there, the taskbar too. So only for somebody who has just named it himself: a screen of
        /// the config can become the primary one when the others are unplugged.
        /// </summary>
        public bool MayBePrimary;
        public string HowToName = InFile;

        /// <summary>Named on the command line, which counts for this time only.</summary>
        public static Wish ByHand(string screen)
        {
            Wish made = new Wish();
            made.Screen = screen;
            made.MayBePrimary = screen != null;
            made.HowToName = "name another one with --screen, by its model or its name";
            return made;
        }

        public static Wish Wrong(string why)
        {
            Wish made = new Wish();
            made.NoWindow = why;
            made.IsWrong = true;
            return made;
        }

        /// <summary>
        /// What `window.screen` in the config says: the id of a model, or `none`. Not the name of a screen, which changes with
        /// the cable. When the config cannot be used there is no window: it can be the one that says so. No value is shown.
        /// </summary>
        /// <param name="json">null: there is no config.</param>
        public static Wish InConfig(string json)
        {
            if (json == null) return new Wish();
            IDictionary<string, object> all;
            try
            {
                all = new JavaScriptSerializer().DeserializeObject(json) as IDictionary<string, object>;
            }
            catch (Exception fault)
            {
                if (!(fault is ArgumentException || fault is InvalidOperationException)) throw;
                all = null;
            }
            object version, window, screen;
            if (all == null || !all.TryGetValue("configVersion", out version) || !object.Equals(version, 1))
                return Wrong("the config cannot be used, and 'mctl doctor' says why");
            if (!all.TryGetValue("window", out window) || window == null) return new Wish();
            IDictionary<string, object> section = window as IDictionary<string, object>;
            if (section == null) return Wrong("\"window\" in the config has to be an object, such as { \"screen\": \"" + Default + "\" }");
            if (!section.TryGetValue("screen", out screen) || screen == null) return new Wish();
            string text = screen as string;
            if (text != null) text = text.Trim();
            Wish made = new Wish();
            if (text == "") return made;
            if (text == None)
            {
                made.NoWindow = "the config says so";
                return made;
            }
            if (text == null || !Regex.IsMatch(text, "^[A-Za-z]{3}[0-9A-Fa-f]{4}$"))
                return Wrong("\"window.screen\" in the config has to be \"" + None + "\" or the id of a model, such as " + Default
                    + ". The name of a screen changes with the cable");
            made.Screen = text;
            return made;
        }
    }

    /// <summary>The screen to cover, or why there is none. It is never a guess.</summary>
    public sealed class ScreenChoice
    {
        public Screen Screen;
        /// <summary>Set when Screen is null. It is for a person who wonders why there is no window.</summary>
        public string WhyNot;

        public static ScreenChoice Choose(IEnumerable<Screen> screens, Wish wish)
        {
            if (wish.NoWindow != null) return No(wish.NoWindow);
            string id = wish.Screen ?? Wish.Default;
            List<Screen> found = new List<Screen>();
            bool isByName = false;
            foreach (Screen one in screens)
            {
                bool hasName = Same(one.Name, id);
                if (!hasName && !one.Models.Exists(delegate(string model) { return Same(model, id); })) continue;
                isByName = isByName || hasName;
                found.Add(one);
            }

            if (found.Count == 0) return No((wish.Screen != null
                ? "no screen is " + id
                : "no screen was named, and the one that is taken then, a Xeneon Edge (" + id + "), is not there")
                + ". To change that, " + wish.HowToName);
            if (found.Count > 1) return No(found.Count + " screens are " + id + ", and nothing says which one");
            // Another monitor shows the same picture, so the window would be on that one too.
            if (found[0].Models.Count > 1 && !isByName)
                return No(id + " shows the same picture as another screen");
            if (found[0].Primary && !wish.MayBePrimary)
                return No(id + " is the primary screen now, and the window would lie over everything there");
            ScreenChoice chosen = new ScreenChoice();
            chosen.Screen = found[0];
            return chosen;
        }

        private static ScreenChoice No(string why)
        {
            ScreenChoice none = new ScreenChoice();
            none.WhyNot = why;
            return none;
        }

        private static bool Same(string a, string b)
        {
            return string.Equals(a, b, StringComparison.OrdinalIgnoreCase);
        }
    }
}
