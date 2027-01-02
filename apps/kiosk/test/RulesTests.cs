// The tests of what the window decides without Windows. test/kiosk.int.test.ts compiles this with the
// compiler of Windows, runs it, and shows each line. A framework for tests would be a dependency.

using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;

namespace MControl.Kiosk.Tests
{
    public static class RulesTests
    {
        private static int failed;

        private static void Test(string name, Action body)
        {
            try
            {
                body();
                Console.WriteLine("ok " + name);
            }
            catch (Exception fault)
            {
                failed++;
                Console.WriteLine("FAILED " + name + ": " + fault.Message);
            }
        }

        private static void Equal(object expected, object actual)
        {
            if (!object.Equals(expected, actual))
                throw new Exception("expected <" + (expected ?? "null") + "> but got <" + (actual ?? "null") + ">");
        }

        private static Screen Of(string name, string model, bool primary)
        {
            Screen made = new Screen();
            made.Name = @"\\.\" + name;
            if (model != null) made.Models.AddRange(model.Split('+'));
            made.Primary = primary;
            return made;
        }

        private static void Chooses(string expected, string wanted, params Screen[] screens)
        {
            Takes(expected, Wish.ByHand(wanted), screens);
        }

        private static void Takes(string expected, Wish wish, params Screen[] screens)
        {
            ScreenChoice choice = ScreenChoice.Choose(screens, wish);
            Equal(expected, choice.Screen == null ? null : choice.Screen.Name.Substring(4));
            Equal(expected == null, choice.WhyNot != null);
        }

        private static string WhyNot(string wanted, params Screen[] screens)
        {
            return ScreenChoice.Choose(screens, Wish.ByHand(wanted)).WhyNot;
        }

        private static HubState Says(int code, string output, string errors)
        {
            Said said = new Said();
            said.Code = code;
            said.Output = output;
            said.Errors = errors;
            return HubState.Of(said);
        }

        private static HubState Is(HubIs state)
        {
            HubState made = new HubState();
            made.Is = state;
            return made;
        }

        /// <summary>
        /// The hub of a user, and what the program does about it. Each event takes a second. So a test is a list of events, and
        /// says what the program knows at each look and nothing in between.
        /// </summary>
        private sealed class Story
        {
            private readonly bool isOlderMctl;
            private DateTime now = new DateTime(2027, 1, 2, 8, 0, 0, DateTimeKind.Utc), stop = DateTime.MinValue;
            private HubIs hub = HubIs.Stopped;
            private DateTime started;
            public readonly Care Care;

            public Story(bool startsHub, HubIs before, bool isOlderMctl)
            {
                this.isOlderMctl = isOlderMctl;
                // Of the day before, when the user has stopped the hub too.
                hub = before;
                started = now.AddHours(-9);
                stop = now.AddHours(-8);
                Care = new Care(startsHub, stop, now);
            }

            public Story() : this(true, HubIs.Stopped, false) { }

            private Story Then(HubIs next)
            {
                now = now.AddSeconds(1);
                hub = next;
                return this;
            }

            /// <summary>A hub comes, whoever has started it.</summary>
            public Story Starts() { Then(HubIs.Running); started = now; return this; }
            public Story Crashes() { return Then(HubIs.Crashed); }
            /// <summary>By the user, with `mctl hub stop`. It marks what a hub has left, so that is "stopped" too.</summary>
            public Story Stop() { Then(HubIs.Stopped); if (!isOlderMctl) stop = now; return this; }
            /// <summary>The same, before its last word: the hub has just been ended by force, or could not be ended and then crashed.</summary>
            public Story StopByForce() { Then(HubIs.Crashed); if (!isOlderMctl) stop = now; return this; }
            public Story Is(HubIs state) { return Then(state); }
            /// <summary>Something else sets the clock of the computer.</summary>
            public Story Clock(int seconds) { now = now.AddSeconds(seconds); return this; }

            private HubState Now()
            {
                HubState made = new HubState();
                made.Is = hub;
                if (hub == HubIs.Crashed) made.Started = started;
                return made;
            }

            public Story Look(Next expected)
            {
                now = now.AddSeconds(1);
                Equal(expected, Care.After(Now(), stop, stop, now));
                return this;
            }

            /// <summary>The user stops the hub when it has just been said that it runs.</summary>
            public Story LookAndStopByForce()
            {
                DateTime before = stop;
                StopByForce();
                Equal(Next.Watch, Care.After(new HubState(), before, stop, now));
                return this;
            }

            /// <summary>A look that decides on a start, as this time of three.</summary>
            public Story LookAndStart(int time)
            {
                Look(Next.Start);
                Equal(time == 0 ? 0 : time == 1 ? 5000 : time == 2 ? 15000 : 30000, Care.PauseMs);
                Equal(time != 0, Care.Line.Contains("(" + time + " of 3)"));
                return this;
            }

            public Story After(bool mayStart)
            {
                Equal(mayStart, Care.MayStart(Now(), stop));
                return this;
            }

            /// <summary>The start of the program itself, and what happens meanwhile.</summary>
            public Story OwnStart(Action<Story> meanwhile)
            {
                After(true);
                meanwhile(this);
                now = now.AddSeconds(1);
                Care.StartIsOver(now, true);
                return this;
            }

            /// <summary>It takes longer than the program waits for it, so the program does not see how it ends.</summary>
            public Story OwnStartTakesTooLong()
            {
                After(true);
                now = now.AddSeconds(60);
                Care.StartIsOver(now, false);
                return this;
            }

            public Story OwnStart() { return OwnStart(delegate { Starts(); }); }
            public Story OwnStartFails() { return OwnStart(delegate { }); }
            public Story Says(string part)
            {
                if (!Care.Line.Contains(part)) throw new Exception("its line is: " + Care.Line);
                return this;
            }
        }

        /// <summary>A hub of this program runs, and is looked after.</summary>
        private static Story Running() { return new Story().LookAndStart(0).OwnStart().Look(Next.Watch); }

        private static string NodeOf(string recorded, string path, params string[] there)
        {
            Node found = Node.Find(recorded, path, "C:\\programs", delegate(string file) { return Array.IndexOf(there, file) >= 0; });
            return found == null ? null : found.File;
        }

        /// <summary>
        /// How long the program takes in milliseconds to get these answers of `mctl hub status`, one after the other.
        /// int.MaxValue: it does not ask that often, because it waits until hub.json changes.
        /// </summary>
        /// <param name="isOfUser">The hub that has crashed is one that somebody else has started meanwhile.</param>
        private static long TimeFor(bool isFirst, bool isOfUser, HubIs[] answers)
        {
            DateTime begin = new DateTime(2027, 1, 2, 8, 0, 0, DateTimeKind.Utc);
            Care care = new Care(isFirst, DateTime.MinValue, begin);
            DateTime started = begin.AddHours(isOfUser ? 1 : -1);
            long waited = 0;
            for (int next = 0; next < answers.Length; )
            {
                HubState hub = Is(answers[next++]);
                hub.Started = started;
                if (care.After(hub, DateTime.MinValue, DateTime.MinValue, begin) != Next.Start)
                {
                    if (next < answers.Length && care.LookAgainMs == int.MaxValue) return int.MaxValue;
                    waited += care.LookAgainMs;
                    continue;
                }
                waited += care.PauseMs;
                // Without a pause it does not ask again.
                if (care.PauseMs > 0)
                {
                    if (next == answers.Length) break;
                    hub = Is(answers[next++]);
                    hub.Started = started;
                }
                if (care.MayStart(hub, DateTime.MinValue)) care.StartIsOver(started, true);
                else waited += care.LookAgainMs;
            }
            return waited;
        }

        private static void Refuses(params string[] args)
        {
            try { Options.Parse(args); }
            catch (UsageException) { return; }
            throw new Exception("it was taken");
        }

        public static int Main()
        {
            Screen laptop = Of("DISPLAY1", "LEN1234", true);
            Screen desk = Of("DISPLAY3", "DEL5678", false);

            // The window is on its screen and on no other.
            Test("the screen is there", delegate { Chooses("DISPLAY2", null, laptop, Of("DISPLAY2", "CRXED00", false), desk); });
            Test("the screen is not there", delegate
            {
                Chooses(null, null, laptop, desk);
                Equal("no screen was named, and the one that is taken then, a Xeneon Edge (CRXED00), is not there. To change that, name another one with --screen, by its model or its name",
                    WhyNot(null, laptop, desk));
                Equal("no screen is ABC0001. To change that, name another one with --screen, by its model or its name", WhyNot("ABC0001", laptop, desk));
            });
            Test("no screen at all", delegate { Chooses(null, null); });
            Test("another screen has its place", delegate { Chooses("DISPLAY7", null, desk, Of("DISPLAY7", "CRXED00", false), Of("DISPLAY2", "LEN1234", true)); });
            Test("two screens match", delegate
            {
                Chooses(null, null, laptop, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false));
                Equal("2 screens are CRXED00, and nothing says which one",
                    WhyNot(null, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false)));
            });
            Test("one of two that match, named by its name", delegate { Chooses("DISPLAY4", @"\\.\DISPLAY4", laptop, Of("DISPLAY2", "CRXED00", false), Of("DISPLAY4", "CRXED00", false)); });
            Test("the primary screen only when the user has named it", delegate
            {
                Chooses(null, null, Of("DISPLAY1", "CRXED00", true), desk);
                Chooses("DISPLAY1", "CRXED00", Of("DISPLAY1", "CRXED00", true), desk);
                Chooses("DISPLAY1", @"\\.\DISPLAY1", laptop, desk);
            });
            Test("a screen that the user has named, in other letters", delegate { Chooses("DISPLAY3", "del5678", laptop, desk, Of("DISPLAY2", "CRXED00", false)); });
            Test("the default is not taken when the user has named another one that is away", delegate { Chooses(null, "DEL5678", laptop, Of("DISPLAY2", "CRXED00", false)); });
            Test("a screen that shows the picture of another screen", delegate
            {
                Chooses(null, null, Of("DISPLAY1", "LEN1234+CRXED00", false));
                Chooses("DISPLAY1", @"\\.\DISPLAY1", Of("DISPLAY1", "LEN1234+CRXED00", false));
            });
            Test("a screen whose model Windows does not know", delegate { Chooses(null, null, Of("DISPLAY1", null, false)); });

            // What the config says.
            Test("the config names the model", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\" del5678 \"}}");
                Equal("del5678", wish.Screen);
                Takes("DISPLAY3", wish, laptop, desk, Of("DISPLAY2", "CRXED00", false));
            });
            Test("a screen of the config that has become the primary one is not covered", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\"DEL5678\"}}");
                Takes(null, wish, Of("DISPLAY3", "DEL5678", true));
                Equal("DEL5678 is the primary screen now, and the window would lie over everything there",
                    ScreenChoice.Choose(new Screen[] { Of("DISPLAY3", "DEL5678", true) }, wish).WhyNot);
            });
            Test("the config names no screen", delegate
            {
                foreach (string json in new string[] { null, "{\"configVersion\":1}", "{\"configVersion\":1,\"window\":null}", "{\"configVersion\":1,\"window\":{}}",
                    "{\"configVersion\":1,\"window\":{\"screen\":null}}", "{\"configVersion\":1,\"window\":{\"screen\":\" \"}}" })
                    Takes("DISPLAY2", Wish.InConfig(json), laptop, Of("DISPLAY2", "CRXED00", false));
            });
            Test("the config wants no window", delegate
            {
                Wish wish = Wish.InConfig("{\"configVersion\":1,\"window\":{\"screen\":\"none\"}}");
                Takes(null, wish, laptop, Of("DISPLAY2", "CRXED00", false));
                Equal(false, wish.IsWrong);
            });
            Test("a config that cannot be used gives no window, and shows no value", delegate
            {
                foreach (string json in new string[] { "{", "[]", "", "{\"configVersion\":2}", "{\"window\":{}}", "{\"configVersion\":1,\"window\":\"s3cret\"}",
                    "{\"configVersion\":1,\"window\":{\"screen\":7}}", "{\"configVersion\":1,\"window\":{\"screen\":\"s3cret\"}}",
                    "{\"configVersion\":1,\"window\":{\"screen\":\"\\\\\\\\.\\\\DISPLAY2\"}}" })
                {
                    Wish wish = Wish.InConfig(json);
                    Equal(true, wish.IsWrong);
                    Equal(false, wish.NoWindow.Contains("s3cret"));
                    Takes(null, wish, Of("DISPLAY2", "CRXED00", false));
                }
            });

            // The hub is looked after.
            Test("what mctl says about the hub", delegate
            {
                Equal(HubIs.Running, Says(0, "The hub runs.\n  Process:  1234\n", "").Is);
                Equal(1234, Says(0, "The hub runs.\n  Process:  1234\n", "").Process);
                Equal(HubIs.Stopped, Says(1, "No hub runs.\nStart it with: mctl hub start\n", "").Is);
                Equal(HubIs.Crashed, Says(1, "No hub runs.\nThe last one did not stop cleanly:\n", "").Is);
                Equal(HubIs.Stopped, Says(1, "No hub runs.\nThe last one did not stop cleanly:\nIt was told to stop.\n", "").Is);
                Equal(HubIs.Unclear, Says(1, "The hub is starting.\n  Process:  1234\n", "").Is);
                Equal("A hub runs, but it does not answer.", Says(1, "", "A hub runs, but it does not answer.\nmore").Said);
                Equal(HubIs.Unclear, Says(-1, "", "").Is);
            });
            Test("when a hub that has crashed was started", delegate
            {
                string said = "No hub runs.\nThe last one, 1.0.0 (a folder), started at 2027-01-02T07:08:09.123Z and did not stop cleanly:\n";
                Equal(new DateTime(2027, 1, 2, 7, 8, 9, 123, DateTimeKind.Utc), Says(1, said, "").Started);
                Equal(DateTime.MinValue, Says(1, said.Replace("2027-", "yesterday "), "").Started);
            });
            Test("after the logon a hub is started, whatever was before", delegate
            {
                foreach (HubIs before in new HubIs[] { HubIs.Stopped, HubIs.Crashed })
                    new Story(true, before, false).LookAndStart(0).OwnStart().Look(Next.Watch);
                new Story(true, HubIs.Running, false).Look(Next.Watch);
            });
            Test("a first start that fails is tried three times more", delegate
            {
                foreach (HubIs before in new HubIs[] { HubIs.Stopped, HubIs.Crashed })
                {
                    Story story = new Story(true, before, false);
                    for (int i = 0; i <= Care.Most; i++) story.LookAndStart(i).OwnStartFails();
                    story.Look(Next.Wait).Says("3 times were not enough").Look(Next.Wait);
                }
                // The same with a hub that gets so far that it leaves a record.
                Story other = new Story();
                for (int i = 0; i <= Care.Most; i++) other.LookAndStart(i).OwnStart(delegate { other.Starts().Crashes(); });
                other.Look(Next.Wait).Says("3 times were not enough");
                // Once one runs, what was before does not count.
                new Story().LookAndStart(0).OwnStartFails().LookAndStart(1).OwnStart().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
            });
            Test("a hub that crashes four times is started again three times, and then it is quiet", delegate
            {
                Story story = Running();
                for (int i = 1; i <= Care.Most; i++)
                    story.Crashes().LookAndStart(i).Says("the hub ended and nobody has stopped it").OwnStart().Look(Next.Watch);
                story.Crashes().Look(Next.Wait).Says("3 times were not enough").Look(Next.Wait);
                // The user starts one: that is a new beginning, also when it has crashed before a look.
                story.Starts().Look(Next.Watch).Crashes().LookAndStart(1).OwnStart().Look(Next.Watch);
                story.Crashes().LookAndStart(2).OwnStart().Crashes().LookAndStart(3).OwnStart().Crashes().Look(Next.Wait);
                story.Starts().Crashes().LookAndStart(1).After(true);
            });
            Test("a hub that the user starts after three tries without any is looked after as well", delegate
            {
                Story story = new Story();
                for (int i = 0; i <= Care.Most; i++) story.LookAndStart(i).OwnStartFails();
                story.Look(Next.Wait).Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
                new Story().LookAndStart(0).OwnStartFails().Starts().Crashes().LookAndStart(1).Says("the hub ended and nobody").OwnStart().Look(Next.Watch);
            });

            // Both at once, in every order: a stop by the user wins, and a hub that crashed without one is back.
            Test("stopped: no hub, until somebody starts one", delegate
            {
                Running().Stop().Look(Next.Wait).Says("was stopped").Look(Next.Wait)
                    .Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
            });
            Test("stopped, started and crashed before a look: that hub is started again", delegate
            {
                Running().Stop().Starts().Crashes().LookAndStart(1).OwnStart().Look(Next.Watch);
                // After the stop was seen, and the start was not.
                Running().Stop().Look(Next.Wait).Starts().Crashes().LookAndStart(1).OwnStart().Look(Next.Watch);
            });
            Test("the same again and again: each of those hubs is one of the user, with three tries of its own", delegate
            {
                Story story = Running();
                for (int i = 0; i < 5; i++) story.Stop().Starts().Crashes().LookAndStart(1).OwnStart().Look(Next.Watch);
            });
            Test("crashed and then stopped: it is left alone", delegate
            {
                Running().Crashes().Stop().Look(Next.Wait);
                Running().Stop().Starts().Crashes().Stop().Look(Next.Wait);
            });
            Test("stopped during the pause: that start does not happen", delegate
            {
                Running().Crashes().LookAndStart(1).Stop().After(false).Says("was stopped while").Look(Next.Wait);
                // Started again and crashed as well, all in the pause: that hub is another one, so it is looked at anew.
                Running().Crashes().LookAndStart(1).Stop().Starts().Crashes().After(false).Says("something else").LookAndStart(1).After(true);
            });
            Test("stopped while the first start waits for its next try: no hub, whatever the record says", delegate
            {
                foreach (HubIs before in new HubIs[] { HubIs.Stopped, HubIs.Crashed })
                {
                    new Story(true, before, false).LookAndStart(0).OwnStartFails().LookAndStart(1).Stop().Is(before).After(false).Look(Next.Wait);
                    new Story(true, before, false).LookAndStart(0).OwnStartFails().Stop().Is(before).Look(Next.Wait);
                }
            });
            Test("stopped while a start of the program is under way: that hub is none that the user has started", delegate
            {
                // It ends at once, without a record or with one that is younger than the stop.
                new Story().LookAndStart(0).OwnStart(delegate(Story story) { story.Stop(); }).Look(Next.Wait);
                new Story().LookAndStart(0).OwnStart(delegate(Story story) { story.Stop().Starts().Crashes(); }).Look(Next.Wait).Look(Next.Wait);
                Running().Crashes().LookAndStart(1).OwnStart(delegate(Story story) { story.Stop().Starts().Crashes(); }).Look(Next.Wait)
                    // And one that he starts then is his.
                    .Starts().Crashes().LookAndStart(1).After(true);
            });
            Test("a stop is over once a hub is seen running after it, whoever has started that one", delegate
            {
                // While a start of the program is under way, so that nobody can tell whose hub it is.
                Running().Crashes().LookAndStart(1).OwnStart(delegate(Story story) { story.Stop().Starts(); }).Look(Next.Watch).Crashes().LookAndStart(2).After(true);
                // And when the clock was set back in between: it says that the hub is older than the stop.
                Running().Stop().Look(Next.Wait).Clock(-120).Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
                Running().Stop().Clock(-120).Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
            });
            Test("the clock is set back after three tries: a hub that the user starts then has three of its own", delegate
            {
                Story story = Running();
                for (int i = 1; i <= Care.Most; i++) story.Crashes().LookAndStart(i).OwnStart().Look(Next.Watch);
                story.Crashes().Look(Next.Wait).Clock(-3600).Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
                // The same when none of the tries has brought a hub.
                story = Running().Crashes();
                for (int i = 1; i <= Care.Most; i++) story.LookAndStart(i).OwnStartFails();
                story.Look(Next.Wait).Clock(-3600).Starts().Look(Next.Watch).Crashes().LookAndStart(1).After(true);
            });
            Test("the clock is set back after a crash: the tries are not counted anew each time", delegate
            {
                Story story = Running().Starts().Crashes().Clock(-3600);
                for (int i = 1; i <= Care.Most; i++) story.LookAndStart(i).OwnStartFails();
                story.Look(Next.Wait).Says("3 times were not enough");
            });
            Test("a start that takes too long and whose hub comes after all is one of the three", delegate
            {
                foreach (bool isSeen in new bool[] { true, false })
                {
                    Story story = Running().Crashes();
                    for (int i = 1; i <= Care.Most; i++)
                    {
                        story.LookAndStart(i).OwnStartTakesTooLong().Starts();
                        if (isSeen) story.Look(Next.Watch);
                        story.Crashes();
                    }
                    story.Look(Next.Wait).Says("3 times were not enough");
                    // Also when it comes only then. But the next one is of somebody else.
                    story.Starts().Look(Next.Watch).Crashes();
                    if (!isSeen) story.Look(Next.Wait).Starts().Look(Next.Watch).Crashes();
                    story.LookAndStart(1).After(true);
                }
                // It comes in the pause before the next start. It can be one of the user as well, and nobody can tell: then that one has only
                // the tries that are left. To begin anew for it would go on for ever with a hub that is late each time.
                Story late = Running().Crashes();
                for (int i = 1; i < Care.Most; i += 2)
                    late.LookAndStart(i).OwnStartTakesTooLong().LookAndStart(i + 1).Starts().After(false).Look(Next.Watch).Crashes();
                late.LookAndStart(3).OwnStartTakesTooLong().Look(Next.Wait).Says("3 times were not enough");
                // The one before it was too slow, and the hub of that one comes last.
                Running().Crashes().LookAndStart(1).OwnStartTakesTooLong().LookAndStart(2).OwnStartFails().Starts().Crashes().LookAndStart(3).After(true);
                // Once it was seen, the next one that crashes before a look is of somebody else again.
                Running().Crashes().LookAndStart(1).OwnStartTakesTooLong().Starts().Look(Next.Watch).Stop().Starts().Crashes().LookAndStart(1).After(true);
                // A stop meanwhile is not over because of it.
                Running().Crashes().LookAndStart(1).OwnStartTakesTooLong().Stop().Starts().Crashes().Look(Next.Wait);
            });
            Test("stopped and started in the same moment: in doubt the stop wins", delegate
            {
                Running().Stop().Clock(-1).Starts().Crashes().Look(Next.Wait);
                Running().Stop().Starts().Crashes().LookAndStart(1).After(true);
            });
            Test("stopped by force: also before the last word of the stop", delegate
            {
                Running().StopByForce().Look(Next.Wait).Says("was stopped").Is(HubIs.Stopped).Look(Next.Wait);
                Running().Crashes().LookAndStart(1).StopByForce().After(false).Look(Next.Wait);
                // And when it came between the look at the time of the stop and the answer that the hub runs.
                Running().LookAndStopByForce().Look(Next.Wait);
                // That word never comes, and the user starts one himself.
                Running().StopByForce().Look(Next.Wait).Starts().Crashes().LookAndStart(1).After(true);
            });
            Test("an older mctl does not write down when it has stopped a hub, and says only that none runs", delegate
            {
                Story story = new Story(true, HubIs.Stopped, true).LookAndStart(0).OwnStart().Look(Next.Watch);
                story.Crashes().LookAndStart(1).Stop().After(false).Says("was stopped while").Look(Next.Wait);
                story.Starts().Crashes().LookAndStart(1).OwnStart().Look(Next.Watch).Stop().Look(Next.Wait);
                // By force it looks like a crash: apps/kiosk/README.md says so.
                story.Starts().Look(Next.Watch).StopByForce().LookAndStart(1).After(true);
            });
            Test("a hub that somebody starts while the next start is waiting is the one to look after", delegate
            {
                Story story = Running().Crashes().LookAndStart(1).Starts().After(false).Look(Next.Watch);
                // Not one of this program, so the count begins anew.
                for (int i = 1; i <= Care.Most; i++) story.Crashes().LookAndStart(i).OwnStart();
                story.Crashes().Look(Next.Wait);
            });
            Test("after an update no hub is started when none ran, and one that crashes later is", delegate
            {
                new Story(false, HubIs.Stopped, false).Look(Next.Wait).Starts().Crashes().LookAndStart(1).After(true);
            });

            // What is not clear.
            Test("a hub that hangs, or another program in its place, is left alone", delegate
            {
                Story story = new Story().Is(HubIs.Unclear).Look(Next.Wait);
                Equal(15000, story.Care.LookAgainMs);
                story.Look(Next.Wait);
                Equal(30000, story.Care.LookAgainMs);
                story.Is(HubIs.Running).Look(Next.Watch).Is(HubIs.Unclear).Look(Next.Wait);
                Equal(15000, story.Care.LookAgainMs);
            });
            Test("an answer that is not clear right before a start costs no try", delegate
            {
                Story story = Running().Crashes();
                for (int i = 0; i < 4; i++)
                {
                    story.LookAndStart(1).Is(HubIs.Unclear).After(false);
                    // But the next look comes later each time.
                    Equal(15000 << i, story.Care.LookAgainMs);
                    story.Is(HubIs.Crashed);
                }
                // A start makes the wait short again.
                story.LookAndStart(1).OwnStartFails().Is(HubIs.Unclear).Look(Next.Wait);
                Equal(15000, story.Care.LookAgainMs);
                story.Is(HubIs.Crashed);
                for (int i = 2; i <= Care.Most; i++) story.LookAndStart(i).OwnStartFails();
                story.Look(Next.Wait);
            });
            Test("no order of answers makes the program ask again and again without a longer and longer pause", delegate
            {
                // No hub runs in between: each of those was started by somebody. All orders of eleven answers, and then one for a day.
                HubIs[] kinds = new HubIs[] { HubIs.Crashed, HubIs.Stopped, HubIs.Unclear }, answers = new HubIs[11];
                long least = int.MaxValue;
                for (int order = 0; order < 177147; order++)
                {
                    for (int i = 0, rest = order; i < answers.Length; i++, rest /= 3) answers[i] = kinds[rest % 3];
                    least = Math.Min(least, Math.Min(TimeFor(true, false, answers), TimeFor(false, true, answers)));
                }
                if (least < 60000) throw new Exception("eleven questions within " + least + " ms");
                HubIs[] day = new HubIs[300];
                for (int i = 0; i < day.Length; i++) day[i] = i % 2 == 0 ? HubIs.Crashed : HubIs.Unclear;
                Equal(true, TimeFor(false, false, day) >= 24 * 3600000);
            });
            Test("the pauses while nothing is clear", delegate
            {
                Equal(15000, Pauses.Unclear(0));
                Equal(30000, Pauses.Unclear(1));
                Equal(600000, Pauses.Unclear(1000));
            });
            Test("which Node is taken", delegate
            {
                const string path = "relative;C:\\;\"C:\\new node\\\";C:\\other";
                Equal("C:\\old\\node.exe", NodeOf("C:\\old\\node.exe", path, "C:\\old\\node.exe", "C:\\other\\node.exe"));
                Equal("C:\\new node\\node.exe", NodeOf("C:\\old\\node.exe", path, "C:\\new node\\node.exe", "C:\\other\\node.exe", "relative\\node.exe"));
                Equal("C:\\programs\\nodejs\\node.exe", NodeOf("", null, "C:\\programs\\nodejs\\node.exe"));
                Equal(null, NodeOf("", path, "relative\\node.exe"));
            });

            // The window leads nowhere else.
            Test("the address of the hub is read from the file of mctl", delegate
            {
                Equal("http://127.0.0.1:29640", Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://127.0.0.1:29640/#code=abc\">"));
                Equal(null, Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://example.com/#code=abc\">"));
                Equal(null, Addresses.HubIn("<meta http-equiv=\"refresh\" content=\"0;url=http://127.0.0.1:80.example.com/#code=abc\">"));
                Equal(null, Addresses.HubIn(""));
            });
            Test("only the hub may be shown", delegate
            {
                const string hub = "http://127.0.0.1:29640";
                foreach (string good in new string[] { hub, hub + "/", hub + "/#/settings", hub + "/?a=b#code=x" })
                    Equal(good, Addresses.IsOfHub(good, hub) ? good : null);
                foreach (string bad in new string[] { "http://127.0.0.1:29641/", "https://127.0.0.1:29640/", "http://localhost:29640/",
                    "http://127.0.0.1:29640@example.com/", "http://x@127.0.0.1:29640/", "https://example.com/", "file:///C:/x.html", "about:blank", "javascript:alert(1)", "" })
                    Equal(null, Addresses.IsOfHub(bad, hub) ? bad : null);
                Equal(false, Addresses.IsOfHub(hub, null));
            });

            // People paste the log.
            Test("the log has no path, no user and no code", delegate
            {
                string users = "C:" + @"\Users\";
                Equal("The hub cannot write there: <path>", Clean.Line("The hub cannot write there: " + users + @"jo smith\.m-control", "jo"));
                Equal("open <path> failed", Clean.Line("open '" + users + @"jo smith\a b.js' failed", ""));
                Equal("at <path>", Clean.Line("at file:///C:/a/open.html#code=s3cret", ""));
                Equal("at <path>", Clean.Line(@"at \\server\share\jo", "jo"));
                Equal("it is <user>, not john", Clean.Line("it is Jo, not john", "jo"));
                Equal("http://127.0.0.1:1/#code=<code>", Clean.Line("http://127.0.0.1:1/#code=s3cret", ""));
                Equal("one two", Clean.Line("one\r\ntwo", ""));
            });
            Test("the log keeps the name of a screen", delegate { Equal(@"\\.\DISPLAY2  2560x720", Clean.Line(@"\\.\DISPLAY2  2560x720", "")); });
            Test("the first line of what a program said", delegate
            {
                Equal("No hub runs.", Clean.FirstLine("\r\n No hub runs.\r\nStart it."));
                Equal("it said nothing", Clean.FirstLine(""));
            });

            Test("a log that is full makes room, and the one before stays", delegate
            {
                string folder = Path.Combine(Path.GetTempPath(), "kiosk-log-" + Guid.NewGuid());
                Directory.CreateDirectory(folder);
                try
                {
                    string file = Path.Combine(folder, "window.log");
                    Log log = new Log(file, 200);
                    for (int i = 0; i < 20; i++) log.Write("line " + i + " of a log that gets full");
                    Equal(2, Directory.GetFiles(folder).Length);
                    string now = File.ReadAllText(file), before = File.ReadAllText(file + ".1");
                    Equal(true, now.Contains("line 19 ") && !now.Contains("line 0 ") && now.Length < 400);
                    // Nothing is missing between the two.
                    int first = int.Parse(Regex.Match(now, "line (\\d+)").Groups[1].Value);
                    Equal(true, before.Contains("line " + (first - 1) + " "));
                }
                finally { Directory.Delete(folder, true); }
            });
            Test("a log that somebody has open costs a line, and nothing else", delegate
            {
                string file = Path.GetTempFileName();
                try
                {
                    using (File.Open(file, FileMode.Open, FileAccess.Read, FileShare.None)) new Log(file, 200).Write("lost");
                    // KeeperTests.cs reads like this while the program writes.
                    using (File.Open(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) new Log(file, 200).Write("kept");
                    Equal(true, File.ReadAllText(file).TrimEnd().EndsWith(" kept"));
                }
                finally { File.Delete(file); }
            });

            // Who has the keyboard.
            Test("the keyboard: who had it before, and when it went", delegate
            {
                Keyboard keyboard = new Keyboard();
                DateTime at = new DateTime(2027, 1, 1);
                IntPtr editor = new IntPtr(1), ours = new IntPtr(2), other = new IntPtr(3);
                Equal(null, keyboard.Went(editor, "notepad", false, at));
                Equal("THIS WINDOW HAS THE KEYBOARD (time 1). Before it: notepad", keyboard.Went(ours, "m-control-window", true, at));
                Equal(editor, keyboard.Before);
                Equal(null, keyboard.Went(ours, "m-control-window", true, at));
                Equal("the keyboard went to Code after 250 ms", keyboard.Went(other, "Code", false, at.AddMilliseconds(250)));
                Equal(other, keyboard.Before);
                Equal(1, keyboard.Times);
            });
            Test("the keyboard: nobody has it for a moment", delegate
            {
                Keyboard keyboard = new Keyboard();
                Equal(null, keyboard.Went(IntPtr.Zero, "", false, DateTime.Now));
                Equal("THIS WINDOW HAS THE KEYBOARD (time 1). Before it: nobody", keyboard.Went(new IntPtr(2), "m-control-window", true, DateTime.Now));
                Equal(null, keyboard.Went(IntPtr.Zero, "", false, DateTime.Now));
                Equal(true, keyboard.IsHere);
            });

            Test("the hub is tried again within 15 seconds, however often it failed", delegate
            {
                Equal(2000, Pauses.After(0));
                Equal(2000, Pauses.After(1));
                Equal(3000, Pauses.After(2));
                Equal(10000, Pauses.After(1000));
            });

            Test("what it is started with", delegate
            {
                Options all = Options.Parse(new string[] { "--node=C:\\a b\\node.exe", "--mctl=x=y.js", "--screen=DEL5678" });
                Equal("C:\\a b\\node.exe", all.Node);
                Equal("x=y.js", all.Mctl);
                Equal("DEL5678", all.Screen);
                Equal(null, Options.Parse(new string[] { "--check" }).Screen);
                Equal(true, Options.Parse(new string[] { "--stop" }).Stop);
                Equal(true, all.IsOfCheckout);
                Equal(false, Options.Parse(new string[0]).IsOfCheckout);
                Equal(true, Options.Parse(new string[] { "--after-switch" }).AfterSwitch);
            });
            Test("what it refuses, a demo too", delegate
            {
                Refuses("--demo");
                Refuses("--node=a");
                Refuses("--mctl=b");
                Refuses("--check", "--screen=");
                Refuses("--node=a", "--mctl=b", "--demo");
                Refuses("--node=a", "--mctl=b", "--demo=twenty");
            });

            return failed == 0 ? 0 : 1;
        }
    }
}
