import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, expect, it, vi } from 'vitest';
import { Shell } from '../src/shell/shell';
import { VERSION } from '../src/version';
import { fakeSystem, resizeTo } from './page';

/** The places that the shell has for others, in whatever order they are given. */

@Component({
  imports: [Shell],
  template: `
    <mc-shell>
      <i over-board>over</i>
      <i>board</i>
      @if (true) {
        <i lane-calm>calm</i>
      }
      <i lane-list>list</i>
      <i lane-top>top</i>
    </mc-shell>
  `,
})
class Filled {}

afterEach(() => vi.unstubAllGlobals());

it.each([
  [2560, 720],
  [1920, 1080],
])('each has its place at %i × %i', async (width, height) => {
  fakeSystem();
  resizeTo(width, height);
  TestBed.configureTestingModule({
    providers: [
      provideZonelessChangeDetection(),
      provideRouter([]),
      { provide: VERSION, useValue: 'v1' },
    ],
  });
  const fixture = TestBed.createComponent(Filled);
  await fixture.whenStable();
  const inside = (selector: string) =>
    [...fixture.nativeElement.querySelector(selector).children].map(
      (one: Element) => one.textContent
    );
  expect(inside('.lane-body')).toEqual(['top', 'list', 'calm']);
  expect(inside('main')).toEqual(['board', 'over']);
});
