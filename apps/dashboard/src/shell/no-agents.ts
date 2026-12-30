import { Component } from '@angular/core';

/**
 * What the board says while no agent can be read: a plain statement that promises nothing. It is right
 * only for a hub without a session. B-123 puts a component of its own in this place, which knows how
 * many the hub has.
 */
@Component({
  selector: 'mc-no-agents',
  template: `
    <h2>No agents yet</h2>
    <p>
      This version of m-control cannot read an agent session yet. When it can,
      each session gets its place here.
    </p>
  `,
})
export class NoAgents {}

/** The same in the lane, in one line. */
@Component({
  selector: 'mc-lane-no-agents',
  template: `
    <h2>No agents</h2>
    <p>This version reads none yet.</p>
  `,
})
export class LaneNoAgents {}
