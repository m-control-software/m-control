// The ring of the keyboard focus, for smoke-page.mjs: whoever uses the keyboard sees where he is only by it.
//
// It can lie outside of its control, where no other check looks. So this gives the focus to one control after the
// other, forwards and backwards, because a part that scrolls stops at another place then, and looks at the ring on
// all four sides: nothing may cut it, and nothing may lie over it.
//
// A ring that is inside of its control can also be covered by what is in there, and only a picture shows that:
// checkInsideRings() takes some of the kitchen sink, where Chrome draws many controls at once as if each had the focus.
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

/** Runs in the page: where the two pictures differ on the ring of a control, by control and side. */
async function differences([pngs, selector]) {
  const [as, bare] = await Promise.all(
    pngs.map(async (png) => {
      const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes]));
      const { width, height } = image;
      const canvas = new OffscreenCanvas(width, height).getContext('2d');
      canvas.drawImage(image, 0, 0);
      return canvas.getImageData(0, 0, width, height);
    })
  );
  // Of 255. Chrome can round the same colour in another way, and nobody sees that.
  const UNSEEN = 8;
  const isSame = (x, y) => {
    const at = (y * as.width + x) * 4;
    return [0, 1, 2].every(
      (i) => Math.abs(as.data[at + i] - bare.data[at + i]) < UNSEEN
    );
  };
  const faults = [];
  for (const [n, el] of [...document.querySelectorAll(selector)].entries()) {
    const name = `${n + 1}. ${el.innerText.trim().split('\n')[0]}`;
    const { outlineOffset, boxShadow } = getComputedStyle(el);
    // With the light line on both sides of it. The inner one ends in the middle of a pixel, which is left out.
    const depth =
      Math.floor(
        Math.max(
          -parseFloat(outlineOffset),
          parseFloat(/([\d.]+)px inset$/.exec(boxShadow)?.[1] ?? 0)
        )
      ) - 1;
    if (!(depth > 0)) faults.push(`${name}: has no ring inside`);
    const box = el.getBoundingClientRect();
    // Chrome draws a box from a whole pixel to a whole pixel.
    const [left, top, right, bottom] = [
      box.left,
      box.top,
      box.right,
      box.bottom,
    ].map(Math.round);
    if (left < 0 || top < 0 || right > as.width || bottom > as.height)
      faults.push(`${name}: is not on the picture`);
    const sides = new Map();
    for (let y = top; y < bottom; y++)
      for (let x = left; x < right; x++) {
        const [side, far] = Object.entries({
          left: x - left,
          right: right - 1 - x,
          top: y - top,
          bottom: bottom - 1 - y,
        }).reduce((a, b) => (b[1] < a[1] ? b : a));
        if (far < depth && !isSame(x, y)) {
          const at = (y * as.width + x) * 4;
          const inks = [as, bare].map(({ data }) => data.slice(at, at + 3));
          const first = `at ${x - left}, ${y - top}: ${inks.join(' and not ')}`;
          const { count } = sides.get(side) ?? { count: 0 };
          sides.set(side, {
            first: sides.get(side)?.first ?? first,
            count: count + 1,
          });
        }
      }
    for (const [side, { first, count }] of sides)
      faults.push(
        `${name}: something in it covers its ring ${side}, ${count} pixels, the first ${first}`
      );
  }
  return faults;
}

/**
 * Two pictures of a stage of the kitchen sink, where all of these controls look as with the focus: as they are, and with
 * nothing in them. Whatever differs on a ring lies over it.
 */
async function coveredInside(tab, selector) {
  await tab
    .locator(selector)
    .first()
    .evaluate((one) => one.closest('.stage').scrollIntoView());
  const cdp = await tab.context().newCDPSession(tab);
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
      nodeId: root.nodeId,
      selector,
    });
    assert.ok(nodeIds.length > 0, `${selector} is nowhere`);
    for (const nodeId of nodeIds)
      await cdp.send('CSS.forcePseudoState', {
        nodeId,
        forcedPseudoClasses: ['focus', 'focus-visible'],
      });
    const draw = async () => (await tab.screenshot()).toString('base64');
    // Chrome draws what moves on a layer of its own, and then what comes after it too, with other roundings. So
    // nothing moves on either picture.
    await tab.evaluate(() => {
      window.bare_ = new CSSStyleSheet();
      window.bare_.replaceSync(
        '*, ::before, ::after { animation: none !important; }'
      );
      document.adoptedStyleSheets.push(window.bare_);
    });
    const as = await draw();
    await tab.evaluate((all) => {
      window.bare_.replaceSync(`
        *, ::before, ::after { animation: none !important; }
        :is(${all}) { color: transparent !important; }
        :is(${all}) *, :is(${all}) *::before, :is(${all}) *::after,
        :is(${all})::before, :is(${all})::after { visibility: hidden !important; }
      `);
    }, selector);
    const bare = await draw();
    await tab.evaluate(() => {
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter(
        (one) => one !== window.bare_
      );
    });
    return await tab.evaluate(differences, [[as, bare], selector]);
  } finally {
    // The looks of the focus go with the session.
    await cdp.detach();
  }
}

/** Where every control with a ring inside is, in each size and status. */
const INSIDE = [
  '#every-status-1 mc-tile',
  '#every-status-2 mc-tile',
  '#every-status-compact mc-tile',
  '#page-strip-settings-appearance .sections-list .pick',
  '#page-strip-settings-about .page',
];

/** Runs in the page: something over the ring of five tiles, and gives what undoes it. */
function plantInside(selector) {
  const sides = ['left', 'right', 'top', 'bottom'];
  const tiles = [...document.querySelectorAll(selector)];
  const all = sides.map((side, i) => {
    const one = document.createElement('i');
    const away = sides[i ^ 1];
    one.style.cssText = `position: absolute; inset: 20px; ${side}: 0; ${away}: calc(100% - 5px); background: gray`;
    tiles[i].append(one);
    return one;
  });
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(
    `.is-planted .tile-title::before { content: ""; position: absolute; inset: 0 0 auto; height: 5px; background: gray; z-index: 2; }`
  );
  document.adoptedStyleSheets.push(sheet);
  tiles[4].classList.add('is-planted');
  window.unplant_ = () => {
    for (const one of all) one.remove();
    tiles[4].classList.remove('is-planted');
  };
}

/** What a unit is on the stages of the tiles: so large that a part of a line is a pixel. */
const UNIT_PX = 9;

/** For a tab with the kitchen sink, in a window of 2880 × 1100. First this has to find what is planted, as checkTheCheck does. */
export async function checkInsideRings(tab) {
  const [first] = INSIDE;
  await tab.evaluate(
    async ([stages, unit]) => {
      for (const one of document.querySelectorAll(stages))
        one.closest('.stage-in').style.setProperty('--u', `${unit}px`);
      // The boards measure themselves, and then their texts.
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    },
    [INSIDE.filter((one) => one.includes('mc-tile')).join(), UNIT_PX]
  );
  await tab.evaluate(plantInside, first);
  const planted = await coveredInside(tab, first);
  await tab.evaluate(() => window.unplant_());
  const found = planted.map((one) =>
    one.replace(/^(\d+)\..* its ring (\w+),.*/, '$1 $2')
  );
  for (const one of ['1 left', '2 right', '3 top', '4 bottom', '5 top'])
    assert.ok(found.includes(one), `${one} is not found: ${planted.join()}`);
  const faults = [];
  for (const selector of INSIDE)
    for (const one of await coveredInside(tab, selector))
      faults.push(`${selector}: ${one}`);
  assert.deepEqual(faults, [], 'the rings inside of their controls');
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
