# m-control Vision

One portable control center for one developer's working day.

This page says why m-control exists and what it will never be.
[ROADMAP.md](ROADMAP.md) says what it covers, in which order, and what comes when.

## Why it exists

Working with AI agents means running several at once, in terminals, editors and the
cloud. Each one stops now and then to ask something. Finding out which one is waiting
means cycling through many windows.

That is the core problem. If m-control solves only this, it has paid for itself.
Everything else is built on top. Reminders, pull requests and work items have the same
shape: something needs you, and you should not have to go looking for it. The day's plan
and personal tools are there because they belong to the same working day.

## For whom

For its owner: one developer, at a desk with up to three screens.

It has to survive a change of employer. Generic code lives in this repository, personal
material in a private one, and client material stays in the client's own directories
([ADR-0009](adr/0009-repository-topology-and-personal-work-split.md)).

The repository is public, and its licence lets anyone read, use and change the code, but not make
a competing product of it ([ADR-0019](adr/0019-the-code-is-under-the-polyform-shield-licence.md)).
What gets built follows one person's needs.

## A good day with it

This is the goal, not today's state.

- **One look answers it.** From the chair you see how many sessions need you, which ones,
  and for how long. Every session keeps its spot, so the light alone tells you which one
  it is.
- **Quiet means quiet.** When nothing needs you, the screen says so, and it names the
  sessions it cannot read.
- **You are told when you are not looking.** The longer a wait lasts, the harder it is to
  miss. A reminder is as hard to miss as an agent.
- **You act where you are.** A session that m-control started is answered on the
  dashboard. For any other, it says where to answer. Some agents offer a channel for
  permission requests. Where that works, you can approve or deny on the dashboard too.
- **Work that waits on you comes with its reason.** A pull request says why it is there,
  and two taps start an agent on it.
- **The command line works on its own.** `mctl` and its tools run as before, also with the
  dashboard and its hub switched off.

## What it will never be

- **A product.** No customers, pricing, licence keys, teams or marketplace.
- **A cloud service.** It runs on your own machine, and nothing is exposed to the
  internet. Your phone or tablet may connect to it one day, but it stays on your machine.
- **A replacement for the tools you work with.** Editors, CI, monitoring and issue
  trackers keep their jobs. m-control shows your agent sessions, your pull requests, and the
  reviews and work items that wait on you, and helps you act on them.
- **A hidden hand in your sessions.** It writes only to sessions it owns. It answers in
  another one only through a channel that the agent offers for it.
- **A copy of client data.** It keeps metadata. Transcripts stay in the agent's own
  storage and are read when you ask.
- **Calm when it does not know.** What it cannot read is shown as unknown, never as idle.

The rules behind these are the principles in [ROADMAP §2](ROADMAP.md#2-principles).

## How the owner will know that it works

By using it, not by counting finished items:

1. **A week of daily work without cycling through windows** to find the agent that waits.
   This is the one that matters.
2. **Its calm can be trusted.** A session it cannot read never looks idle.
3. **Nothing that worked before broke**: the command line, the Stream Deck and mouse
   profiles, the client packs.
4. **Every extra is in daily use, or it is dropped.**

Each phase has its own exit criterion in [ROADMAP §4](ROADMAP.md#4-phases).
