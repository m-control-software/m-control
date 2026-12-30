import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { ICONS, type IconId } from '@m-control/tokens';

/**
 * An icon of the tokens: `<svg mcIcon="settings" />`. There they are text, and the page takes no text
 * as HTML, so this makes their elements. Every one of them is a single tag.
 */
@Directive({
  selector: 'svg[mcIcon]',
  host: { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
})
export class Icon {
  readonly mcIcon = input.required<IconId>();

  constructor() {
    const svg = inject<ElementRef<SVGElement>>(ElementRef).nativeElement;
    effect(() => svg.replaceChildren(...shapesOf(ICONS[this.mcIcon()], svg)));
  }
}

function shapesOf(text: string, { ownerDocument, namespaceURI }: SVGElement) {
  return [...text.matchAll(/<(\w+)([^>]*)\/>/g)].map(([, tag, attributes]) => {
    const shape = ownerDocument.createElementNS(namespaceURI, tag);
    for (const [, name, value] of attributes.matchAll(/([\w-]+)="([^"]*)"/g))
      shape.setAttribute(name, value);
    return shape;
  });
}
