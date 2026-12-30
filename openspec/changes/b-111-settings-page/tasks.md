# Tasks

A test comes first in each group, and is seen failing. `design.md` has the decision behind each task. Nothing here
depends on question 1. Group 5 depends on question 2: with b it is one component with two rows and a sentence.

## 1. The frame

- [ ] 1.1 The routes `settings/appearance`, `keyboard`, `about`; the list of sections as data; `Settings` as the frame
  with an outlet, and Appearance of today as the first section. Tests of the routes and of the marked section
- [ ] 1.2 The heading of a section follows the width of the font; "Close" stays in view when the sections scroll
- [ ] 1.3 The built page next to the pictures of the proposal, in the four windows: what differs is repaired or named

## 2. The look of a screen

- [ ] 2.1 `Appearance`: theme, font and motion, with the entry, the attributes, the other windows and the colour of the
  bar. Tests for each value, an unknown one, and a field of a newer page that is kept
- [ ] 2.2 `public/appearance.js` sets all four before the first frame; its test compares its lists with the tokens
- [ ] 2.3 The rows Theme, Font and Motion, and the line for a system that asks for less motion
- [ ] 2.4 A chosen font is loaded before it is shown

## 3. Keys and the focus

- [ ] 3.1 The list of keys as data, the section Keyboard, and `?`
- [ ] 3.2 The focus when the settings are opened and when they are left

## 4. The check

- [ ] 4.1 `smoke-page-shell.mjs`: the sections in eleven windows and six fonts; choosing by touch, mouse and keyboard;
  the first frame; a second tab; another browser; every listed key; the focus

## 5. About

- [ ] 5.1 The version and the contract; the licence of m-control as an asset of the page
- [ ] 5.2 `about/licences`: the three texts, as text, and what it says when one cannot be fetched

## 6. Documents

- [ ] 6.1 `docs/design/README.md` ("Settings", "Touch, mouse and keyboard", "Not confirmed yet"), `CHANGELOG.md`,
  `apps/dashboard/AGENTS.md` (the head script has lists that a test compares with the tokens)
- [ ] 6.2 The pictures leave the change, the specs are synced and the change is archived
