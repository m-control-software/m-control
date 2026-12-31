// The ring of the keyboard focus, for smoke-page.mjs: whoever uses the keyboard sees where he is only by it.
//
// It can lie outside of its control, where no other check looks. So this gives the focus to one control after the
// other, forwards and backwards, because a part that scrolls stops at another place then, and looks at the ring on
// all four sides: nothing may cut it, and nothing may lie over it.
//
// checkWindow() of smoke-page-shell.mjs does it in every place and window, and smoke-page-tiles.mjs with long names,
// where the tooltip is.

import assert from 'node:assert/strict';

/**
 * Runs in the page. A ring takes no part in the layout and cannot be asked for, so a box of its size is put into the
 * control, and Chrome is asked what is on top at the line of the ring: anything else than this box covers or cuts it.
 */
export async function ringFaults() {
  const faults = new Set();
  let seen = 0;
  const { activeElement: before } = document;
  const scrolled = [...document.querySelectorAll('*')]
    .filter((one) => one.scrollTop || one.scrollLeft)
    .map((one) => [one, one.scrollTop, one.scrollLeft]);
  // What lets the mouse through covers a ring all the same. The page itself may do nothing of this.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    *, ::before, ::after { pointer-events: auto !important; }
    .btn::before, .pick::before, .tab::before { pointer-events: none !important; }
    .has-probe { overflow: visible !important; }
  `);
  document.adoptedStyleSheets.push(sheet);
  const probe = document.createElement('i');
  const nameOf = (el) =>
    el.ariaLabel || el.innerText.trim().split('\n')[0] || el.className;

  /** How far the ring reaches out of its control, with the light line around it. */
  const reachOf = (el) => {
    const { outlineStyle, outlineWidth, outlineOffset, boxShadow } =
      getComputedStyle(el);
    if (outlineStyle === 'none' || !(parseFloat(outlineWidth) > 0)) return null;
    const outline = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    const shadows = boxShadow
      .split(/,(?![^(]*\))/)
      .filter((one) => !one.includes('inset'))
      .map((one) => parseFloat(one.match(/-?[\d.]+px/g)?.[3] ?? 0));
    return parseFloat(outlineOffset) < 0
      ? { reach: 0, isInside: true }
      : { reach: Math.max(outline, ...shadows), isInside: false };
  };

  const lookAt = async (el) => {
    el.focus({ focusVisible: true });
    if (document.activeElement !== el) return;
    seen++;
    // The page answers to the focus of a tile, with its names.
    for (let i = 0; i < 2 && el.matches('.tile'); i++)
      await new Promise((done) => setTimeout(done));
    const ring = reachOf(el);
    if (!ring) {
      // One that no key leads to has the focus when what had it is gone, and there is nothing to draw around.
      if (el.tabIndex >= 0) faults.add(`${nameOf(el)}: has no ring`);
      return;
    }
    const { reach, isInside } = ring;
    let own = el;
    if (isInside) {
      // What it draws on itself is not asked for below: a line that lies on the ring.
      const depth = -parseFloat(getComputedStyle(el).outlineOffset);
      for (const part of ['::before', '::after']) {
        const { content, borderTopStyle, top } = getComputedStyle(el, part);
        if (
          content !== 'none' &&
          borderTopStyle !== 'none' &&
          parseFloat(top) < depth
        )
          faults.add(`${nameOf(el)}: a line of its own is on its ring`);
      }
    }
    if (!isInside) {
      const { position, borderLeftWidth } = getComputedStyle(el);
      const by = reach + parseFloat(borderLeftWidth);
      probe.style.cssText = `position: absolute; inset: ${-by}px; z-index: 9; margin: 0`;
      el.classList.add('has-probe');
      if (position === 'static') el.style.position = 'relative';
      el.append(probe);
      own = probe;
    }
    const { left, top, right, bottom } = own.getBoundingClientRect();
    // Not on the edge itself: half a pixel is a matter of rounding.
    const [x0, y0, x1, y1] = [left + 0.6, top + 0.6, right - 0.6, bottom - 0.6];
    // Not at a corner: it belongs to two sides, and can be round.
    const corner = Math.max(
      reach,
      parseFloat(getComputedStyle(el).borderRadius) || 0
    );
    const along = (from, to) =>
      Array.from(
        { length: 9 },
        (_, i) => from + corner + ((to - from - 2 * corner) * i) / 8
      );
    for (const [side, points] of Object.entries({
      left: along(y0, y1).map((y) => [x0, y]),
      right: along(y0, y1).map((y) => [x1, y]),
      top: along(x0, x1).map((x) => [x, y0]),
      bottom: along(x0, x1).map((x) => [x, y1]),
    }))
      for (const [x, y] of points) {
        const there = document.elementFromPoint(x, y);
        if (there && own.contains(there)) continue;
        const by = !there
          ? 'the window'
          : there.contains(el)
            ? `cut, and ${[there.localName, ...there.classList].join('.')} is there`
            : [there.localName, ...there.classList].join('.');
        faults.add(`${nameOf(el)}: its ring is not whole ${side}: ${by}`);
        break;
      }
    if (!isInside) {
      probe.remove();
      el.classList.remove('has-probe');
      if (el.getAttribute('class') === '') el.removeAttribute('class');
      el.style.removeProperty('position');
    }
  };
  const all = [
    ...(document.querySelector('.planted') ?? document).querySelectorAll(
      'a[href], button, [tabindex]'
    ),
  ];
  for (const el of [...all, ...all.toReversed()]) await lookAt(el);

  document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
    (one) => one !== sheet
  );
  if (before && before !== document.body) before.focus({ preventScroll: true });
  else document.activeElement?.blur();
  for (const [one, y, x] of scrolled) one.scrollTo(x, y);
  return { faults: [...faults], seen };
}

/** Runs in the page: controls whose ring something cuts or covers, each named by what has to be found. */
function plantFaults() {
  const add = (parent, name, style) => {
    const one = document.createElement(name);
    one.style.cssText = style;
    parent.append(one);
    return one;
  };
  const place = add(
    document.body,
    'div',
    'position: fixed; inset: 0; z-index: 99'
  );
  place.className = 'planted';
  let count = 0;
  /** A box with a control in it that has room for its ring, but for what `more` says. */
  const plant = (name, box, more = '') => {
    const at = `left: ${10 + (count % 6) * 100}px; top: ${10 + Math.floor(count / 6) * 60}px`;
    const parent = add(
      place,
      'div',
      `position: absolute; width: 90px; height: 50px; ${at}; ${box}`
    );
    const button = add(
      parent,
      'button',
      `position: absolute; min-height: 0; inset: 15px; ${more}`
    );
    button.className = 'btn';
    button.ariaLabel = name;
    count += 1;
    return parent;
  };
  for (const side of ['left', 'right', 'top', 'bottom']) {
    for (const box of [
      'overflow: hidden',
      'overflow: auto',
      'overflow: clip',
      'contain: paint',
      'clip-path: inset(0)',
    ])
      plant(`${side}, ${box}`, box, `${side}: 1px`);
    // The mouse goes through it, and the eye does not.
    add(
      plant(`${side}, covered`, ''),
      'p',
      `position: absolute; z-index: 5; inset: 0; margin: 0; pointer-events: none; ${{ left: 'right', right: 'left', top: 'bottom', bottom: 'top' }[side]}: calc(100% - 14px)`
    );
  }
  plant('none', '', 'outline: none');
  const wanted = count;
  plant('fine', '');
  plant('fine too', 'overflow: hidden');
  return wanted;
}

/** A check that finds nothing says nothing, so first it has to find these. */
export async function checkTheCheck(tab) {
  const wanted = await tab.evaluate(plantFaults);
  const { faults } = await tab.evaluate(ringFaults);
  await tab.evaluate(() => document.querySelector('.planted').remove());
  // Each on its own side and on no other one.
  const planted = faults.filter((one) =>
    /^(none: has no ring|(\w+), .+: its ring is not whole \2)/.test(one)
  );
  assert.deepEqual(
    [planted.length, faults.length],
    [wanted, wanted],
    faults.join('\n')
  );
}

export async function checkRings(tab, what) {
  const { faults, seen } = await tab.evaluate(ringFaults);
  assert.deepEqual(faults, [], `${what}: the focus`);
  assert.ok(seen > 0, `${what}: nothing gets the focus`);
}
