// What `pnpm look` runs inside of the browser. Playwright sends the text of each
// function, so none of them can use anything from outside of itself.

/** Every word, control and size on the visible stages. */
export function findProblems({ touch, onTile, decide, textMin, minTouchPx }) {
  const problems = [];
  let words = 0;
  let controls = 0;
  const style = (el) => getComputedStyle(el);
  const paints = (s) =>
    s.backgroundImage !== 'none' ||
    !/, 0\)$|^transparent$/.test(s.backgroundColor);

  // Where the letters are in the line of a font, as shares of its height.
  const canvas = document.createElement('canvas').getContext('2d');
  const lines = new Map();
  const lineOf = ({ fontWeight, fontFamily }) => {
    const font = `${fontWeight} 1000px ${fontFamily}`;
    if (!lines.has(font)) {
      canvas.font = font;
      const m = canvas.measureText('H');
      const height = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent;
      lines.set(font, {
        baseline: m.fontBoundingBoxAscent / height,
        capital: m.actualBoundingBoxAscent / height,
      });
    }
    return lines.get(font);
  };

  /** Without the padding: a text that needs it has no room left. */
  const inside = (el, s) => {
    const r = el.getBoundingClientRect();
    return {
      left: r.left + parseFloat(s.paddingLeft),
      right: r.right - parseFloat(s.paddingRight),
      top: r.top + parseFloat(s.paddingTop),
      bottom: r.bottom - parseFloat(s.paddingBottom),
    };
  };

  for (const stage of document.querySelectorAll('.stage')) {
    if (stage.offsetParent === null) continue;
    const id = stage.id;
    const unit = parseFloat(
      style(stage.firstElementChild).getPropertyValue('--u')
    );
    const report = (kind, what, by, size = 0) =>
      problems.push({ kind, screen: id, what: what.trim(), by, size });

    // The box that a text must not leave: the nearest one that hides what is
    // outside of it, or that has a colour of its own.
    const limits = new Map();
    const limitsOf = (el) => {
      if (limits.has(el)) return limits.get(el);
      const above =
        el === stage
          ? { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 }
          : limitsOf(el.parentElement);
      const s = style(el);
      const hides = s.overflowX !== 'visible' || s.overflowY !== 'visible';
      let box = above;
      if (hides || paints(s) || el.tagName === 'BUTTON') {
        const r = inside(el, s);
        const scrolls = /auto|scroll/.test(s.overflowY);
        const inX = s.overflowX !== 'visible' || paints(s) || !hides;
        const inY =
          !scrolls && (s.overflowY !== 'visible' || paints(s) || !hides);
        box = {
          left: inX ? Math.max(above.left, r.left) : above.left,
          right: inX ? Math.min(above.right, r.right) : above.right,
          // What is scrolled away can be scrolled back.
          top: scrolls ? -1e9 : inY ? Math.max(above.top, r.top) : above.top,
          bottom: scrolls
            ? 1e9
            : inY
              ? Math.min(above.bottom, r.bottom)
              : above.bottom,
        };
      }
      limits.set(el, box);
      return box;
    };

    /** What is scrolled away covers nothing outside of the part that scrolls. */
    const scrollers = new Map();
    const scrollerOf = (el) => {
      if (el === stage) return null;
      if (!scrollers.has(el)) {
        const { overflowY } = style(el);
        const box = el.getBoundingClientRect();
        scrollers.set(
          el,
          /auto|scroll/.test(overflowY)
            ? { top: box.top, bottom: box.bottom }
            : scrollerOf(el.parentElement)
        );
      }
      return scrollers.get(el);
    };

    const seen = [];
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const el = node.parentElement;
      const text = node.data.replace(/\s+/g, ' ');
      if (text.trim() === '' || el.closest('svg')) continue;
      // It has a place, and nobody sees it: what lies below an open session.
      if (style(el).visibility === 'hidden') continue;
      words++;
      const size = parseFloat(style(el).fontSize);
      if (size < textMin * unit - 0.01) {
        report('too small', text, `${(size / unit).toFixed(2)} units`);
      }
      const isUser = el.closest('[data-user]') !== null;
      const box = limitsOf(el);
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width === 0) continue;
        // From the baseline to the top of a capital, not the whole line.
        const { baseline, capital } = lineOf(style(el));
        const bottom = r.top + r.height * baseline;
        const ink = {
          left: r.left,
          right: r.right,
          top: bottom - r.height * capital,
          bottom,
        };
        // Chrome puts a baseline on a whole pixel, and `H` is not exactly as tall as
        // the font says. So a hair up or down is no fault.
        const hair = 1 + size * 0.01;
        const over = Math.max(
          box.left - ink.left,
          ink.right - box.right,
          box.top - ink.top - hair,
          ink.bottom - box.bottom - hair
        );
        if (!isUser && over > 0.5) {
          report(
            'cut off',
            text,
            `by ${(over / unit).toFixed(1)} units`,
            over / unit
          );
        }
        seen.push({
          el,
          text,
          isUser,
          left: Math.max(ink.left, box.left),
          right: Math.min(ink.right, box.right),
          top: ink.top,
          bottom: ink.bottom,
          scroller: scrollerOf(el),
        });
      }
    }
    for (const [i, a] of seen.entries()) {
      for (const b of seen.slice(i + 1)) {
        if (a.isUser && b.isUser) continue;
        const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const inView =
          a.scroller === b.scroller ? [] : [a.scroller, b.scroller];
        const y =
          Math.min(a.bottom, b.bottom, ...inView.map((s) => s?.bottom ?? 1e9)) -
          Math.max(a.top, b.top, ...inView.map((s) => s?.top ?? -1e9));
        if (x > 0.5 && y > 0.5) {
          report('covered', a.text, `“${b.text.trim()}”`);
        }
      }
    }

    for (const el of stage.querySelectorAll(
      'button, [tabindex]:not(.reqbody)'
    )) {
      if (el.offsetParent === null) continue;
      controls++;
      const wanted = Math.max(
        (el.closest('.decide') ? decide : el.closest('.act') ? onTile : touch) *
          unit,
        minTouchPx
      );
      // Not the box on the screen: a pressed one is a little smaller.
      const small = Math.min(el.offsetWidth, el.offsetHeight);
      if (small < wanted - 1) {
        report(
          'too small to touch',
          el.textContent.replace(/\s+/g, ' ') || el.ariaLabel || el.className,
          `${small} px, needs ${wanted.toFixed(0)} px`
        );
      }
    }
  }
  return { problems, words, controls };
}

/**
 * With a colour of its own for each role, the colours on the page say which roles
 * meet. `roles` is `{ 'rgb(1, 2, 3)': 'ink' }`.
 */
export function findPairs(roles) {
  const pairs = {};
  const roleOf = (colour) => roles[colour] ?? colour;
  const backOf = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none') {
        return s.backgroundImage.match(/rgba?\([^)]*\)/g).map(roleOf);
      }
      if (!/, 0\)$/.test(s.backgroundColor)) return [roleOf(s.backgroundColor)];
    }
    return ['nothing'];
  };
  const note = (kind, el, what) => {
    if (el.closest('[data-theme] [data-theme], .stage [data-theme]')) return;
    for (const back of backOf(el)) {
      const name = `${roleOf(getComputedStyle(el).color)} on ${back}`;
      pairs[`${kind}: ${name}`] ??= `${el.closest('.stage').id}, “${what}”`;
    }
  };
  for (const stage of document.querySelectorAll('.stage')) {
    const walker = document.createTreeWalker(stage, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const { data, parentElement: el } = walker.currentNode;
      if (data.trim() !== '' && !el.closest('svg'))
        note('text', el, data.trim());
    }
    for (const svg of stage.querySelectorAll('svg.i, svg.icon'))
      note('icon', svg, 'an icon');
  }
  return pairs;
}

/** How every element on the visible stages comes out, by the id of the stage. */
export function computedLooks() {
  const px = (value) =>
    value.replace(/[\d.]+px/g, (n) => `${parseFloat(n).toFixed(1)}px`);
  const look = (el) => {
    const s = getComputedStyle(el);
    const { width, height } = el.getBoundingClientRect();
    return px(
      `${el.tagName} ${s.fontSize} ${s.fontWeight} ${s.lineHeight} ${s.margin} ${s.padding} ${s.color} ${s.backgroundColor} ${width}px ${height}px`
    );
  };
  return Object.fromEntries(
    [...document.querySelectorAll('.stage')]
      .filter((s) => s.offsetParent !== null && s.id !== 'mistakes')
      .map((s) => [s.id, [...s.querySelectorAll('*')].map(look)])
  );
}

/** Shortens a name in its middle, where it does not fit: both ends say something. */
export function shortenNames() {
  for (const el of document.querySelectorAll('.t[data-user]')) {
    const full = (el.dataset.full ??= el.textContent);
    el.textContent = full;
    if (el.scrollWidth <= el.clientWidth) continue;
    // About as many letters as fit, and then one less until they do.
    const share = el.clientWidth / el.scrollWidth;
    let n = Math.ceil(full.length * share) + 1;
    do {
      n--;
      el.textContent = `${full.slice(0, Math.ceil(n * 0.58))}…${full.slice(-Math.floor(n * 0.42))}`;
    } while (n > 8 && el.scrollWidth > el.clientWidth);
  }
}
