import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ICONS, type IconId } from '@m-control/tokens';
import { describe, expect, it } from 'vitest';
import logoOnDark from '../public/brand/logo-on-dark.svg' with {
  loader: 'text',
};
import logoOnLight from '../public/brand/logo-on-light.svg' with {
  loader: 'text',
};
import markOnDark from '../public/brand/mark-on-dark.svg' with {
  loader: 'text',
};
import markOnLight from '../public/brand/mark-on-light.svg' with {
  loader: 'text',
};
import manifestText from '../public/site.webmanifest' with { loader: 'text' };
import { Icon } from '../src/shell/icon';
import { Logo } from '../src/shell/logo';

/** What the page draws, against the files of the brand kit and the icons of the tokens. */

/** The shapes of a drawing without its colours: the page takes those from the theme. */
const shapesOf = (svg: Element) => ({
  viewBox: svg.getAttribute('viewBox'),
  paths: [...svg.querySelectorAll('path')].map((path) => ({
    d: path.getAttribute('d'),
    moved: [path, path.parentElement!].map((one) =>
      one === svg ? null : one.getAttribute('transform')
    ),
    rule: path.parentElement!.getAttribute('fill-rule'),
  })),
});
const drawing = (text: string) =>
  new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;

describe('the logo', () => {
  it.each([
    ['full', logoOnDark],
    ['full', logoOnLight],
    ['mark', markOnDark],
    ['mark', markOnLight],
  ] as const)('%s has the shapes of the kit', async (kind, file) => {
    const fixture = TestBed.createComponent(Logo);
    fixture.componentRef.setInput('kind', kind);
    await fixture.whenStable();
    const svg = fixture.nativeElement.querySelector('svg');
    expect(shapesOf(svg)).toEqual(shapesOf(drawing(file)));
    // The spot is the one shape in the second colour.
    const spot = drawing(file).querySelector('[fill="#FF6900"]');
    const spots = [...svg.querySelectorAll('.logo-spot')];
    expect(spots.map((one) => one.getAttribute('d'))).toEqual([
      spot?.getAttribute('d'),
    ]);
  });
});

describe('an icon', () => {
  @Component({
    imports: [Icon],
    template: `@for (name of names; track name) {
      <svg [mcIcon]="name"></svg>
    }`,
  })
  class AllIcons {
    readonly names = Object.keys(ICONS) as IconId[];
  }

  it('has every shape of the tokens', async () => {
    const fixture = TestBed.createComponent(AllIcons);
    await fixture.whenStable();
    const looks = (svg: Element) =>
      [...svg.children].map((shape) => [
        shape.namespaceURI,
        shape.tagName,
        ...[...shape.attributes].map(({ name, value }) => [name, value]),
      ]);
    const drawn = [...fixture.nativeElement.querySelectorAll('svg')].map(looks);
    const SVG = 'http://www.w3.org/2000/svg';
    const wanted = Object.values(ICONS).map((text) =>
      looks(drawing(`<svg xmlns="${SVG}">${text}</svg>`))
    );
    expect(drawn).toEqual(wanted);
    expect(drawn.flat().length).toBeGreaterThan(15);
  });
});

it('the manifest is the one of the kit, and its addresses are the ones of this page', () => {
  const manifest = JSON.parse(manifestText);
  expect(manifest).toMatchObject({
    name: 'm-control',
    start_url: './',
    scope: './',
    display: 'standalone',
    background_color: '#0C0D10',
    theme_color: '#0C0D10',
  });
  const icons = manifest.icons.map(
    ({ src, sizes, purpose }: Record<string, string>) =>
      `${src} ${sizes} ${purpose}`
  );
  expect(icons).toEqual([
    'icons/icon-192.png 192x192 any',
    'icons/icon-512.png 512x512 any',
    'icons/maskable-192.png 192x192 maskable',
    'icons/maskable-512.png 512x512 maskable',
  ]);
});
