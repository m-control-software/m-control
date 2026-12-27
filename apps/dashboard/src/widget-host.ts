import { NgComponentOutlet } from '@angular/common';
import { Component, input, resource } from '@angular/core';
import { WIDGETS } from './widgets';

/** What B-403 needs: a widget that only the data names, loaded when it is shown. */
@Component({
  selector: 'mc-widget-host',
  imports: [NgComponentOutlet],
  template: `
    @if (widget.error()) {
      <p>No widget "{{ kind() }}".</p>
    } @else if (widget.hasValue()) {
      <ng-container
        *ngComponentOutlet="widget.value(); inputs: settings()"
      ></ng-container>
    } @else {
      <p>Loading</p>
    }
  `,
})
export class WidgetHost {
  readonly kind = input.required<string>();
  readonly settings = input.required<Record<string, unknown>>();
  protected readonly widget = resource({
    params: () => this.kind(),
    loader: async ({ params }) => {
      const load = WIDGETS[params];
      if (!load) throw new Error(`No widget ${params}`);
      return load();
    },
  });
}
