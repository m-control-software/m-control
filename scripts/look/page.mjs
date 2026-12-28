// The specimen as one HTML file for a person: every screen, with a switch for theme,
// brightness, font and motion. It has the fonts inside and needs no network.

import { readFileSync } from 'node:fs';
import { FONTS, THEMES, tokensCss } from '@m-control/tokens';
import { shortenNames } from './measure.mjs';
import { SCREENS } from './specimen.mjs';

const html = String.raw;
const read = (path) => readFileSync(new URL(path, import.meta.url));

/** Every text of the page itself. The screens say what the product says. */
export const LABELS = {
  lang: 'en',
  title: 'm-control: every screen',
  intro: 'Every status and every fixed text, from the tokens.',
  theme: 'Theme',
  mode: 'Brightness',
  modes: { dark: 'Dark', light: 'Light' },
  font: 'Font',
  motion: 'Motion',
  motions: { full: 'Full', reduced: 'Reduced' },
  size: 'Size',
  sizes: { fit: 'Whole screen', large: 'Large' },
  layouts: {
    strip: 'Strip',
    desktop: 'Desktop 16:9',
    ultrawide: 'Ultrawide 21:9',
  },
  /** By the id of a screen. Without one, its own name. */
  screens: {},
};

// Only children of the page itself: a rule that reaches into a screen changes it. `pnpm
// look` compares the screens in here with its own.
const CSS = `
body { background: var(--c-grout); color: var(--c-ink); }
.controls {
  background: var(--c-panel);
  padding: var(--sp-3); display: flex; flex-wrap: wrap; gap: var(--sp-3);
  border-bottom: var(--line-hair) solid var(--c-edge);
}
@media (min-width: 900px) { .controls { position: sticky; top: 0; z-index: 10; } }
.controls > label { display: grid; gap: var(--sp-1); flex: 1 1 130px; }
.controls > label > select {
  font: inherit; color: var(--c-ink); background: var(--c-field);
  border: var(--line-control) solid var(--c-edge); border-radius: var(--r-button);
  min-height: 44px; padding: 0 var(--sp-2); width: 100%;
}
.whole { padding: var(--sp-4) var(--sp-3); }
.whole > h1 { font-size: var(--fs-title); }
.whole > h2 { font-size: var(--fs-action); margin-top: var(--sp-6); }
.whole > h3 { font-size: var(--fs-text); margin: var(--sp-6) 0 var(--sp-2); }
.view { overflow-x: auto; }
.view > .stage { width: 100%; }
[data-of='strip'] { aspect-ratio: 32 / 9; }
[data-of='desktop'] { aspect-ratio: 16 / 9; }
[data-of='ultrawide'] { aspect-ratio: 43 / 18; }
[data-size='large'] [data-of='strip'] { width: 1840px; }
[data-size='large'] [data-of='desktop'] { width: 1920px; }
[data-size='large'] [data-of='ultrawide'] { width: 3180px; }
`;

/** Runs in the page. */
function start(shorten) {
  const root = document.documentElement;
  const again = () => requestAnimationFrame(shorten);
  root.dataset.size = innerWidth < 1200 ? 'large' : 'fit';
  root.dataset.mode = matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
  for (const select of document.querySelectorAll('.controls select')) {
    select.value = root.dataset[select.name] ?? select.value;
    select.onchange = () => {
      root.dataset[select.name] = select.value;
      document.fonts.ready.then(again);
    };
  }
  addEventListener('resize', again);
  document.fonts.ready.then(again);
}

export function specimenPage(labels = LABELS) {
  const fonts = (css) =>
    css.replace(/url\('fonts\/([^']+)'\)/g, (_, name) => {
      const data = read(`../../packages/tokens/fonts/${name}`);
      return `url('data:font/woff2;base64,${data.toString('base64')}')`;
    });
  const css =
    fonts(tokensCss('fonts')) + read('./specimen.css').toString() + CSS;
  const select = (name, label, options) =>
    html`<label>
      ${label}
      <select name="${name}">
        ${Object.entries(options)
          .map(([value, text]) => `<option value="${value}">${text}</option>`)
          .join('')}
      </select>
    </label>`;
  const names = (list) =>
    Object.fromEntries(
      Object.entries(list).map(([id, { name }]) => [id, name])
    );
  // A unit of 4 px, as on a desktop, on every screen that shows the page.
  const own = 'data-layout="desktop" style="--u: 4px"';
  return html`<!doctype html>
    <html lang="${labels.lang}" data-theme="panel" data-font="barlow">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${labels.title}</title>
        <style>
          ${css}
        </style>
      </head>
      <body>
        <nav class="controls" ${own}>
          ${select('theme', labels.theme, names(THEMES))}
          ${select('mode', labels.mode, labels.modes)}
          ${select('font', labels.font, names(FONTS))}
          ${select('size', labels.size, labels.sizes)}
          ${select('motion', labels.motion, labels.motions)}
        </nav>
        <main class="whole" ${own}>
          <h1>${labels.title}</h1>
          <p>${labels.intro}</p>
          ${Object.entries(labels.layouts)
            .map(
              ([layout, title]) =>
                html`<h2>${title}</h2>
                  ${SCREENS.filter((s) => s.layout === layout)
                    .map(
                      (s) =>
                        html`<h3>${labels.screens[s.id] ?? s.name}</h3>
                          <div class="view">
                            <div class="stage" id="${s.id}" data-of="${layout}">
                              ${s.html}
                            </div>
                          </div>`
                    )
                    .join('')}`
            )
            .join('')}
          <h2>SIL Open Font License 1.1</h2>
          <pre style="white-space: pre-wrap; font: inherit">
${read('../../packages/tokens/fonts/OFL.txt')
              .toString()
              .replaceAll('<', '&lt;')}</pre
          >
        </main>
        <script>
          (${start})(${shortenNames});
        </script>
      </body>
    </html>`;
}
