import { Component, computed, inject } from '@angular/core';
import { FONTS } from '@m-control/tokens';
import { Hub } from '../../hub/hub';
import { screenWords } from '../../hub/words';
import { VERSION } from '../../version';
import { Logo } from '../logo';

/** "Barlow, Sofia Sans and Iosevka". The font of the system is not ours. */
const SHIPPED = new Intl.ListFormat('en-GB').format(
  Object.values(FONTS)
    .filter(({ files }) => files.length > 0)
    .map(({ name }) => name)
);

/** What this page is, and which device this screen is to the hub. */
@Component({
  selector: 'mc-about-page',
  imports: [Logo],
  host: { class: 'page', role: 'region', 'aria-label': 'About' },
  template: `
    <header><h2>About</h2></header>
    <mc-logo kind="full" />
    <dl class="facts">
      <div>
        <dt>This page</dt>
        <dd>{{ version }}</dd>
      </div>
      <div>
        <dt>This screen</dt>
        <dd>{{ screen() }}</dd>
      </div>
    </dl>
    <p>m-control is under the PolyForm Shield License 1.0.0.</p>
    <p>The fonts {{ shipped }} are under the SIL Open Font License 1.1.</p>
  `,
})
export class AboutPage {
  private readonly hub = inject(Hub);
  protected readonly version = inject(VERSION);
  protected readonly screen = computed(() => screenWords(this.hub.state()));
  protected readonly shipped = SHIPPED;
}
