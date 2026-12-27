import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { ICONS, MARK, type Status } from '@m-control/contracts';

@Component({
  selector: 'svg[mcIcon]',
  template: '',
  host: {
    '[class]': "'i i-' + mcIcon()",
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    '[innerHTML]': 'paths()',
  },
})
export class Icon {
  readonly mcIcon = input.required<Status | 'settings'>();
  private readonly sanitizer = inject(DomSanitizer);
  // Angular removes SVG from innerHTML. These paths are constants of ours.
  protected readonly paths = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(ICONS[this.mcIcon()])
  );
}

@Component({
  selector: 'svg[mcLogo]',
  template: '',
  host: {
    class: 'logo',
    viewBox: '-8 -8 384 252',
    role: 'img',
    'aria-label': 'm-control',
    '[innerHTML]': 'mark',
  },
})
export class Logo {
  protected readonly mark = inject(DomSanitizer).bypassSecurityTrustHtml(MARK);
}
