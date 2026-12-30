import { Component } from '@angular/core';

/** What the lane says for a hub that has no session: a plain statement that promises nothing. */
@Component({
  selector: 'mc-lane-no-agents',
  template: `
    <h2>No agents</h2>
    <p>This version reads none yet.</p>
  `,
})
export class LaneNoAgents {}
