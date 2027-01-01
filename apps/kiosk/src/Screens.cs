// Which screen the window is for. Nothing here asks Windows, so the tests in ../test/RulesTests.cs give
// it screens that no computer has. Native.cs reads the real ones.

using System;
using System.Collections.Generic;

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

    /// <summary>The screen to cover, or why there is none. It is never a guess.</summary>
    public sealed class ScreenChoice
    {
        /// <summary>What is taken when the user names no screen: the Xeneon Edge, by the id that each of them has. It is only a default.</summary>
        public const string Default = "CRXED00";
        private const string NameOne = ". Name another one with --screen, by its model or its name";

        public Screen Screen;
        /// <summary>Set when Screen is null. It is for a person who wonders why there is no window.</summary>
        public string WhyNot;

        /// <param name="wanted">The id of a model or the name of a screen that the user has named. null: none, so the default.</param>
        public static ScreenChoice Choose(IEnumerable<Screen> screens, string wanted)
        {
            bool isNamed = !string.IsNullOrEmpty(wanted);
            string id = isNamed ? wanted : Default;
            List<Screen> found = new List<Screen>();
            bool isByName = false;
            foreach (Screen one in screens)
            {
                bool hasName = Same(one.Name, id);
                if (!hasName && !one.Models.Exists(delegate(string model) { return Same(model, id); })) continue;
                isByName = isByName || hasName;
                found.Add(one);
            }

            if (found.Count == 0) return No(isNamed
                ? "no screen is " + id + NameOne
                : "no screen was named, and the one that is taken then, a Xeneon Edge (" + id + "), is not there" + NameOne);
            if (found.Count > 1) return No(found.Count + " screens are " + id + ", and nothing says which one");
            // Another monitor shows the same picture, so the window would be on that one too.
            if (found[0].Models.Count > 1 && !isByName)
                return No(id + " shows the same picture as another screen");
            if (found[0].Primary && !isNamed)
                return No(id + " is the primary screen, and nobody has named it");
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
