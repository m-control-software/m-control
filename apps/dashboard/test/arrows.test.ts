import { expect, it } from 'vitest';
import { nextTo } from '../src/shell/arrows';

/** The settings on the strip: two controls below each other, and three beside each other. */
const box = (left: number, top: number, width = 40, height = 10) => ({
  left,
  top,
  width,
  height,
});
const ALL = {
  section: box(0, 10),
  close: box(0, 80),
  system: box(60, 20),
  dark: box(101, 20),
  light: box(142, 20),
};
type Name = keyof typeof ALL;

it.each<[Name, string, Name | undefined]>([
  ['section', 'ArrowDown', 'close'],
  ['section', 'ArrowRight', 'system'],
  ['section', 'ArrowUp', undefined],
  ['section', 'ArrowLeft', undefined],
  ['close', 'ArrowUp', 'section'],
  ['system', 'ArrowRight', 'dark'],
  ['dark', 'ArrowRight', 'light'],
  ['light', 'ArrowRight', undefined],
  ['light', 'ArrowLeft', 'dark'],
  ['system', 'ArrowLeft', 'section'],
])('from %s, %s leads to %s', (from, key, to) => {
  const names = (Object.keys(ALL) as Name[]).filter((name) => name !== from);
  const boxes = names.map((name) => ALL[name]);
  expect(names[nextTo(ALL[from], boxes, key)]).toBe(to);
});
