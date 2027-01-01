// What a script has started and has to end itself: a hub outlives the script that started it, and nobody
// takes a folder in the temp folder away. For scripts/ui-shot.mjs and scripts/smoke-page.mjs.
//
//   const started = new Started();
//   const demo = await started.add(startDemoHub, (hub) => hub.stop());
//   await started.during(async () => { … });
//
// All of it is ended behind `during`, the last one first: when the work is done, when it fails, and after
// Ctrl+C. A Chrome of launchChrome() needs `leavesSignals` for that, or Playwright ends the script itself.
//
// Windows has no signals. Node makes SIGINT of Ctrl+C and SIGHUP of a console that is closed, and nothing
// can be done when another process ends this one.

/** The exit code by which a shell knows that a program was ended by this signal. */
const EXIT_CODES = { SIGINT: 130, SIGTERM: 143, SIGHUP: 129 };

export class Started {
  #ends = [];
  #interrupted = new AbortController();
  #exitCode;
  #listeners = Object.entries(EXIT_CODES).map(([name, exitCode]) => [
    name,
    () => this.#interrupt(exitCode),
  ]);

  constructor() {
    for (const listener of this.#listeners) process.on(...listener);
  }

  /** Aborted by Ctrl+C. What starts something later than that asks it first. */
  get signal() {
    return this.#interrupted.signal;
  }

  /**
   * @param start starts it, at once or with a promise: a start that is cut off is ended too
   * @param end gets what was started
   * @returns what `start` returns. After Ctrl+C it throws, and nothing is started
   */
  add(start, end) {
    this.signal.throwIfAborted();
    const starting = start();
    this.#ends.unshift(async () => {
      let one;
      try {
        one = await starting;
      } catch {
        // It did not start, and whoever waits for it has the reason.
        return;
      }
      await end(one);
    });
    return starting;
  }

  /** Does the work, and ends everything. It throws what the work throws, and after Ctrl+C it ends the script. */
  async during(work) {
    let problem;
    try {
      await Promise.race([
        this.signal.aborted || work(),
        new Promise((resolve) =>
          this.signal.addEventListener('abort', resolve)
        ),
      ]);
    } catch (err) {
      problem = err;
      // Ctrl+C ends a command that runs for the work too, and this process can hear of that one first.
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    for (const end of this.#ends)
      try {
        await end();
      } catch (err) {
        if (problem || this.signal.aborted)
          console.error(`Not everything has ended: ${err.message}`);
        else problem = err;
      }
    for (const listener of this.#listeners) process.off(...listener);
    if (this.signal.aborted) process.exit(this.#exitCode);
    if (problem) throw problem;
  }

  #interrupt(exitCode) {
    // It comes twice when pnpm runs the script: from the terminal, and from pnpm.
    if (this.signal.aborted) return;
    this.#exitCode = exitCode;
    console.error('Interrupted. It ends what it has started, please wait.');
    // The work goes on until what it uses is gone, and then nobody waits for it.
    process.on('unhandledRejection', () => undefined);
    this.#interrupted.abort();
  }
}
