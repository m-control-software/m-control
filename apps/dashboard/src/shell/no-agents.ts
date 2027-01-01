import { Component } from '@angular/core';

/** What the lane says for a hub that has no session. It cannot know that none runs. */
@Component({
  selector: 'mc-lane-no-agents',
  template: `
    <h2>No sessions</h2>
    <p>The hub sees none now.</p>
  `,
})
export class LaneNoAgents {}
