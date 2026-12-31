# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task. It is built on a
`main` that has B-125. Nothing here depends on question 1. Group 5 depends on question 2.

## 1. The frame

- [x] 1.1 The routes `settings/appearance`, `keyboard`, `about`; the list of sections as data; `Settings` as the frame
  with an outlet, and Appearance of today as the first section. Tests of the routes and of the marked section
- [x] 1.2 The heading of a section follows the width of the font; the list of sections scrolls above "Close"; a link
  between sections replaces the entry of the history
- [x] 1.4 `controls.css`: the line around a choice. The brightness row and `pnpm look` still pass
- [x] 1.3 The built page next to the pictures of the proposal, in the four windows: what differs is repaired or named

## 2. The look of a screen

- [x] 2.1 `Appearance`: theme, font and motion, with the entry, the attributes, the other windows and the colour of the
  bar. Tests for each value, an unknown one, and a field of a newer page that is kept
- [x] 2.2 `public/appearance.js` sets all four before the first frame; its test compares its lists with the tokens
- [x] 2.3 The rows Theme, Font and Motion, and the line for a system that asks for less motion
- [x] 2.4 A font is shown only when both weights are loaded, in every window, and tried again when the hub answers.
  Tests with a font that never loads
- [x] 2.5 The check of the chosen theme in its corner

## 3. Keys and the focus

- [x] 3.1 The list of keys as data, the section Keyboard, and `?`, which does nothing under an open notice
- [x] 3.2 The focus: into the settings, between sections, out by Esc, "Close" and back, and a tab that keeps it

## 4. The check

- [x] 4.1 `smoke-page-shell.mjs`, as section 7 of the design: the sections in eleven windows (six fonts in the three
  narrowest, two elsewhere, High contrast chosen once in each); the page of a section may scroll; choosing by touch,
  mouse and keyboard; the first frame; a second tab; another browser; a font while the hub is held; every listed key;
  the focus; back. Its cost in seconds goes into the commit message

## 5. About

- [x] 5.1 "This page", and the two sentences with the names from `FONTS`
- [x] 5.2 "This screen": the sentence of the sign-in moves here from the board of B-125, with its states

## 6. Documents

- [x] 6.1 `docs/design/README.md` ("Settings", "Touch, mouse and keyboard", "Not confirmed yet"), `CHANGELOG.md`,
  `apps/dashboard/AGENTS.md` (the head script has lists that a test compares with the tokens)
- [x] 6.2 The pictures and `drawing/` leave the change, the specs are synced and the change is archived
