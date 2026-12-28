import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * scripts/raw-values.mjs. There is no component yet, so these files stand for
 * them: what an Angular app and a React app would contain, right and wrong. They are
 * all in one run, because each run starts a Node of its own.
 */

const REPO_ROOT = path.resolve(__dirname, '..');
const SCRIPT = path.join(REPO_ROOT, 'scripts', 'raw-values.mjs');

vi.setConfig({ testTimeout: 30_000 });

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'raw-values-'));
  spawnSync('git', ['init', '--quiet'], { cwd: root });
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
});

function check(files: Record<string, string>, dir = root) {
  for (const [file, content] of Object.entries(files)) {
    const target = path.join(dir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  const r = spawnSync(process.execPath, [SCRIPT, `--root=${dir}`], {
    encoding: 'utf8',
    // It takes a second. A pattern that goes back and forth would take hours.
    timeout: 20_000,
  });
  // `✗ <file>:<line>:<column>  <property>: <value>`
  const found = [...r.stderr.matchAll(/^✗ (.+?):(\d+):\d+ {2}(.+)$/gm)].map(
    ([, file, line, what]) => ({ file, line: Number(line), what })
  );
  return { ...r, found };
}

/** One snippet per file. The key is what the check has to say about it. */
function inFiles(ext: string, snippets: string[], wrap = (s: string) => s) {
  return Object.fromEntries(
    snippets.map((s, i) => [`apps/dashboard/src/x${i}.${ext}`, wrap(s)])
  );
}

const component = (template: string) => `
import { Component } from '@angular/core';
@Component({ selector: 'mc-tile', template: \`${template}\` })
export class Tile { #add = 1; #fed() { return this.#add; } }
`;

describe('raw values are found', () => {
  it.each<[string, string, string[], ((s: string) => string)?]>([
    [
      'CSS',
      'css',
      [
        '.a { color: #fff; }',
        '.a { background: linear-gradient(red, var(--c-tile)); }',
        '.a { border: var(--line-hair) solid RebeccaPurple }',
        '.a { fill: rgb(1 2 3 / 50%); }',
        '.a { color: var(--c-ink, #000); }',
        '.a { background: color-mix(in srgb, var(--c-ink) 35%, var(--c-tile)); }',
        '.a { --mine: oklch(70% 0.1 200); }',
        '.a { --mine: teal; }',
        '.a { &:hover { box-shadow: 0 0 0 2px var(--c-ink); } }',
        '.a { font-size: 14px; }',
        '.a { font-size: calc(var(--u) * 4); }',
        '.a { font-size: larger; }',
        '.a { font: 700 1rem/1.2 var(--font); }',
        '.a { font-family: Arial, sans-serif; }',
        '.a { font-weight: bold; }',
        '.a { padding: 0 1.5rem; }',
        '.a { margin-inline-start: calc(var(--u) * 2.5); }',
        '.a { gap: 8px }',
        '.a { border-top-left-radius: 6px; }',
        '.a { border-bottom: 1px solid var(--c-edge); }',
        '.a { outline-width: 2px; }',
        '.a { border-width: thin; }',
        '.a { border: medium solid var(--c-edge); }',
        '.a { font-size: var(--fs-text, 14px); }',
        '.a { font-size: calc(var(--fs-text) * 1.5); }',
        '.a { font-size: max(var(--fs-min), 14px); }',
        '.a { stroke-width: 2; }',
        '.a { transition: opacity .2s; }',
        '.a { animation: mc-spin 6s linear infinite; }',
        '.a { filter: drop-shadow(0 0 var(--sp-1) var(--c-ink)); }',
        '@media (min-width: 600px) { .a { padding: 2px } }',
      ],
    ],
    [
      'SCSS',
      'scss',
      ['$accent: #ff6900;', '.a { .b { color: red; } }', '$c: tomato;'],
    ],
    [
      'an Angular template',
      'html',
      [
        '<p style="color: red">x</p>',
        '<p style="padding: {{ n }}px; margin: 4px">x</p>',
        '<svg><path fill="#fff" /></svg>',
        '<svg><path stroke="white" /></svg>',
        `<p [style.color]="'red'">x</p>`,
        `<p [style.background-color]="on() ? '#fff' : null">x</p>`,
        '<p [style.font-size.px]="14">x</p>',
        '<p [style.padding.rem]="big ? 2 : 1">x</p>',
        '<p [style.animation-duration.ms]="300">x</p>',
        '<p [style.transition-duration.s]="0.3">x</p>',
        `<p [style]="{ color: 'red' }">x</p>`,
        `<p [ngStyle]="{ 'margin.px': 12 }">x</p>`,
        `<path [attr.fill]="'orange'" />`,
        `<mc-tile [accent]="'#ff6900'" />`,
        '<mc-tile accent="#ff6900" />',
        '<style>.a { color: #123456 }</style>',
        '@if (a < b) { <p style="color: red">x</p> }',
        '<p class="bg-[#ff6900]">x</p>',
        '<p class="text-[#000]">x</p>',
        `<p [class]="'text-[#000]'">x</p>`,
        `@let accent = '#ff6900';`,
        `@let accent = on() ? '#fff' : ink();`,
        `<p style="color: {{ on ? '#fff' : '#ff6900' }}">x</p>`,
        `<p style="color: {{ on ? 'red' : 'var(--c-ink)' }}">x</p>`,
        '<p style="padding: {{ n }}px">x</p>',
        `<p [style]="'color: #ff6900; padding: 4px'">x</p>`,
        `<p [style]="on ? 'padding: 4px' : ''">x</p>`,
        '<path fill=white />',
        '<path stroke-width="2" />',
        '<path [attr.stroke-width]="2" />',
        '<text font-size="14">x</text>',
      ],
    ],
    [
      'an inline Angular template',
      'ts',
      [
        '<p style="color: red">x</p>',
        `<p [style.color]="'red'">x</p>`,
        '<b fill="#fff"></b>',
      ],
      component,
    ],
    [
      'an Angular component',
      'ts',
      [
        '@Component({ styles: `:host { color: red }` }) class A {}',
        '@Component({ styles: [`:host { padding: 4px }`] }) class A {}',
        `@Component({ host: { '[style.color]': '"red"' } }) class A {}`,
        `@Component({ host: { style: 'color: red' } }) class A {}`,
        `class A { @HostBinding('style.color') c = 'red'; }`,
        `class A { @HostBinding('style') s = 'color: red'; }`,
        `class A { @HostBinding('style') s = { color: 'red' }; }`,
        `class A { @HostBinding('style.padding.px') p = 4; }`,
        `class A { @HostBinding('style.color') get c() { return 'red'; } }`,
        `renderer.setStyle(el, 'color', 'red');`,
        `renderer.setAttribute(el, 'fill', 'red');`,
      ],
    ],
    [
      'TSX',
      'tsx',
      [
        `const a = <p style={{ color: 'red' }} />;`,
        `const a = <p style={{ color: on ? '#fff' : 'var(--c-ink)' }} />;`,
        'const a = <p style={{ fontSize: 14 }} />;',
        `const a = <p style={{ fontWeight: 700 }} />;`,
        'const a = <p style={{ padding: `${n}px` }} />;',
        `const a = <p style={{ ...b, boxShadow: '0 1px 2px var(--c-ink)' }} />;`,
        '<path fill="white" />;',
        `<path fill={on ? 'white' : 'none'} />;`,
        `const a = <p className="text-[#ff6900]" />;`,
        'const A = styled.p`color: red;`;',
        'const A = css`padding: ${n}px;`;',
        '<path strokeWidth={2} />;',
        '<text fontSize="14" />;',
        "const a = <p style={{ color: `${on ? '#fff' : b}` }} />;",
      ],
    ],
    [
      'other TypeScript',
      'ts',
      [
        `export const accent = '#ff6900';`,
        `export const accent = '#FFF';`,
        `export const accent = 'rgba(0, 0, 0, .5)';`,
        `element.style.color = 'red';`,
        `element.style.setProperty('padding', '4px');`,
        `context.fillStyle = '#ff6900';`,
        `const border = '1px solid #ffffff';`,
        `const border = '1px solid #000000';`,
        `const border = '1px solid #fff';`,
        'const styles = `:host { color: #ffffff }`;',
        'const styles = `:host { color: red }`;',
        'const styles = `.a { padding: 4px; } .b { gap: ${n}px; }`;',
        "const a = `${on ? '#ff6900' : b}`;",
        `element.style['color'] = 'red';`,
        `element.style.color ||= 'red';`,
        `element.style.color ??= 'red';`,
        `element.style!.color = 'red';`,
        `element?.style?.setProperty('color', 'red');`,
        `element.innerHTML = '<p style="color: red">x</p>';`,
        'element.innerHTML = `<path d="M0 0" fill="red"/>`;',
        `element.style.cssText = 'color: red';`,
        `element.setAttribute('style', 'color: red');`,
        `element.setAttribute('fill', 'red');`,
        'const a = html`<p style="color: red">${b}</p>`;',
        'const a = html`<p>${on ? html`<b style="color: red"></b>` : {}}</p>`;',
      ],
    ],
  ])('in %s', (_where, ext, snippets, wrap) => {
    const { found, status } = check(inFiles(ext, snippets, wrap));
    const missed = snippets.filter(
      (_, i) => !found.some((f) => f.file.endsWith(`/x${i}.${ext}`))
    );
    expect(missed).toEqual([]);
    expect(status).toBe(1);
  });
});

describe('a template with a mistake in it', () => {
  const TEMPLATE = `<section class="board" [class.alert]="alert()">
  <article
    class="tile"
    tabindex="0"
    role="button"
    [attr.aria-label]="label()"
    [style.color]="ink()"
    (click)="open.emit(session())"
    (keydown.enter)="open.emit(session())"
  >
    <h2 class="name" title='The project'>{{ session().project }}</h2>
    @if (needsYou()) {
      <button
        type="button"
        class="answer"
        [disabled]="!ready()"
        (click)="answer.emit(session())"
      >
        Answer here
      </button>
    }
  </article>
</section>`;

  // An editor saves such a file all the time. Once, one missing quote took minutes.
  it('does not take long, whichever quote is missing', () => {
    const files = Object.fromEntries(
      [...TEMPLATE.matchAll(/["']/g)].flatMap(({ index }, i) => {
        const broken = TEMPLATE.slice(0, index) + TEMPLATE.slice(index + 1);
        return [
          [`apps/dashboard/src/q${i}.html`, broken],
          [`apps/dashboard/src/q${i}.ts`, component(broken)],
        ];
      })
    );
    const r = check(files);
    expect(r.error).toBeUndefined();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain(`${Object.keys(files).length} files`);
  });

  it('does not take long when it is large', () => {
    const many = (part: string) => part.repeat(20_000 / part.length);
    const r = check({
      'apps/dashboard/src/a.html': `<p ${many('a ')}`,
      'apps/dashboard/src/b.html': `<p class="${many('<a b=c ')}`,
      'apps/dashboard/src/c.html': `<p style="${many('a: {{ b ')}">`,
      'apps/dashboard/src/d.css': `.a { ${many('a:b ')}`,
      'apps/dashboard/src/e.css': `.a { font-size: ${many('var(--a, ')}; }`,
      'apps/dashboard/src/f.ts': `const a = '${many('{ a: b ')}';`,
      'apps/dashboard/src/g.ts': `const a = '${many('a')}';`,
      'apps/dashboard/src/h.ts': `const a = '${many('#fffff ')}';`,
    });
    expect(r.error).toBeUndefined();
    expect(r.status).not.toBe(2);
  });
});

describe('nothing else is', () => {
  it('in code that uses the tokens, or that only looks like a colour', () => {
    const r = check({
      'apps/dashboard/src/good.css': `
        /* was #ff6900, 14px */
        @media (min-width: 600px) { #add { width: 14px; height: 2rem; } }
        #facade:hover { color: var(--c-ink); }
        .red { background: transparent; border: 0; color: currentColor }
        .a { grid-template: auto 1fr / 200px minmax(0, 1fr); inset: 4px; }
        .a { padding: var(--sp-1) 0 calc(var(--sp-3) * -1) auto; margin: -0px; }
        .a { border: var(--line-hair) solid var(--c-edge); border-radius: 50%; }
        .a { font-size: var(--fs-text); font: inherit; transition: none; }
        .a { font-size: var(--tile-name) !important; font-family: var(--mono); }
        .a { animation: var(--motion-spin); transition: opacity 0s; }
        .a { background: url("data:image/svg+xml,%3Csvg fill='red'/%3E"); }
        .a { background: url(img/red.png#fff) var(--c-tile); }
        .a { content: "; color: red"; --n: 3; width: calc(var(--u) * 80); }
        .a { box-shadow: inset 0 0 0 var(--line-ring) var(--c-lit-ring); }
        .a { background-image: linear-gradient(135deg, var(--c-tile) 0 50%); }
        .a { font-size: max(var(--fs-min), var(--fs-text)); }
        .a { font-size: var(--tile-name, var(--fs-text)); stroke-width: var(--icon-stroke); }
        .a { color: CanvasText; animation-name: tan; view-transition-name: red; }`,
      'apps/dashboard/src/good.scss': `
        // color: red; 14px
        .a { &-#{$x} { color: var(--c-ink); } background: url(https://x.y/z); }`,
      'apps/dashboard/src/good.html': `
        <!-- <p style="color: red"> -->
        <input #add #cab value="red"> &#123; #ff6900
        <a [href]="'#abc'" [routerLink]="'#abcdef'" [attr.href]="'#fed'">x</a>
        <p [style.opacity]="0.3" [style.animation-duration.ms]="0">x</p>
        <a href="#facade" id="fff" routerLink="#abcdef">Fix #482, #1482</a>
        <p style="width: 14px; color: var(--c-ink)" title="Red, see #482">x</p>
        <p [style.width.px]="14" [style.color]="ink()" [class.red]="on">x</p>
        <p [style.color]="tone === 'red' ? 'var(--c-fail)' : null">x</p>
        <path fill="none" stroke="currentColor" d="M0 0" />
        <path fill=none stroke-width="var(--icon-stroke)" />
        @let ink = 'var(--c-ink)'; @let title = 'See #482';
        <p style="width: {{ share }}%; color: {{ ink }}" [style]="styles()">x</p>
        <p class="tile [#482]" [attr.title]="'Fixed #482913'">x</p>
        @if (a < b && c > d) { <p (click)="pick('red')">x</p> }`,
      'apps/dashboard/src/good.ts': component(`
        <input #add><p [style.color]="ink()">#482</p>`),
      'apps/dashboard/src/good.tsx': `
        const issue = '#482'; const text = 'See #1482 and #abc'; const r = 'red';
        document.querySelector('#main'); const color = 'red';
        document.querySelector('#add'); root.querySelectorAll('#facade .x');
        el.closest('#fed'); const pull = 'Pull request #482913, #1482'; go('#main');
        const selector = '#add'; router.navigate([], { fragment: '#cab' });
        const json = '{ "color": 1 }'; const t = \`\${n} px, see #\${id}\`;
        element.innerHTML = '<p class="red">x</p>'; element.style.width ||= '14px';
        element.style.width = '14px'; element.setAttribute('fill', 'none');
        export const A = () => <p style={{ color: 'var(--c-ink)', width: 14,
          fontSize: 'var(--fs-text)', margin: 0 }} title="red"
          onClick={() => rgb(1)}>white</p>;`,
      // Not product code, and not a client with a screen of its own.
      'apps/dashboard/test/x.test.ts': `const c = '#ff6900';`,
      'apps/dashboard/e2e/x.spec.ts': `const c = '#ff6900';`,
      'apps/hub/src/x.ts': `const c = '#ff6900';`,
      'apps/mctl/src/x.ts': `const c = '#ff6900';`,
      'packages/tokens/src/x.ts': `const c = '#ff6900';`,
    });
    expect(r.found).toEqual([]);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain('5 files');
  });

  it('on a line that says why', () => {
    const r = check({
      'apps/dashboard/src/x.css': `
/* tokens-ok: the browser needs a fixed colour here */
.a { color: #fff; }
.b { color: #fff; } /* tokens-ok: the same */
.c { color: #fff; } /* tokens-ok: */
.d { color: #fff; }`,
    });
    expect(r.found.map((f) => f.line)).toEqual([5, 6]);
  });
});

describe('the command', () => {
  it('looks at the dashboard and at any other client', () => {
    const bad = '.a { color: red; }';
    const { found } = check({
      'apps/dashboard/src/x.css': bad,
      'apps/deck-plugin/ui/x.css': bad,
      'scripts/look/x.css': bad,
    });
    expect(found.map((f) => f.file)).toEqual([
      'apps/dashboard/src/x.css',
      'apps/deck-plugin/ui/x.css',
      'scripts/look/x.css',
    ]);
  });

  it('says where, what, and what to use instead', () => {
    const r = check({
      'apps/dashboard/src/x.html': '<div>\n  <p style="color: red">x</p></div>',
    });
    expect(r.stderr).toContain('apps/dashboard/src/x.html:2:13  color: red');
    expect(r.stderr).toContain('var(--c-…)');
    expect(r.stderr).toContain('packages/tokens');
  });

  it('fails when it sees no file', () => {
    const r = check({ 'apps/mctl/src/x.ts': '' });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('no file');
  });
});
