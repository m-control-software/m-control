// What counts as a raw value, and where to look for one, for scripts/raw-values.mjs
// (`pnpm raw-values`).
//
// Not checked, because it is layout or cannot be told from other code:
//   - width, height, position, grid tracks, line-height and opacity;
//   - a custom property that holds anything but a colour;
//   - a style object that is not written inside of `style`, also when its type is
//     CSSProperties;
//   - classes of a CSS framework that have a value in their name, such as `p-4`,
//     `text-red-500` or `p-[3px]`. A colour in brackets is found;
//   - `element.animate()`, a canvas, and the text between tags;
//   - a colour by its name in a string that nothing says the use of: `const a = 'red'`;
//   - a value that is put together at run time.

import { extname } from 'node:path';
import ts from 'typescript';

// ── What is raw ───────────────────────────────────────────────────────────

const NAMED = new Set(
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen'.split(
    ' '
  )
);
const HEX = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/i;
const COLOUR_FUNCTION =
  /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\(/i;

/** A number with a unit of length. Per cent is a share of something, not a size. */
const LENGTH =
  /(?<![\w#.-])[-+]?(?:\d+\.?\d*|\.\d+)(?:px|r?em|ex|ch|cap|ic|r?lh|cm|mm|in|p[tc]|q|[sld]?v(?:h|w|min|max|b|i)|cq(?:h|w|b|i|min|max))\b/gi;
const TIME = /(?<![\w#.-])[-+]?(?:\d+\.?\d*|\.\d+)m?s\b/gi;
const isZero = (n) => parseFloat(n) === 0;
const rawLength = (v) =>
  (v.match(LENGTH) ?? []).some((n) => !isZero(n)) || /var\(\s*--u\b/.test(v);
/** Variables, and what chooses between them. A number would make a new value. */
function onlyTokens(value) {
  let rest = value;
  for (let before = ''; before !== rest; ) {
    before = rest;
    rest = rest.replace(/var\(\s*--(?!u\s*[,)])[\w-]+\s*(?:,\s*)?\)/g, '');
  }
  return /^(?:(?:calc|min|max|clamp)\(|inherit|unset|initial|revert|[\s,/()])*$/i.test(
    rest
  );
}

const COLOUR_PROPERTY =
  /^(?:color|fill|stroke|background(?:-color|-image)?|.*-color|border(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?|outline|box-shadow|text-shadow|filter|backdrop-filter|column-rule|text-decoration|mask(?:-image)?|bgcolor)$/;

/** Which properties a rule is for, what it refuses, and what to use instead. */
const RULES = [
  {
    of: /^font-size$/,
    raw: (v) => !onlyTokens(v),
    use: 'a text size: var(--fs-…)',
  },
  {
    of: /^font-family$/,
    raw: (v) => !onlyTokens(v),
    use: 'var(--font) or var(--mono)',
  },
  {
    of: /^font-weight$/,
    raw: (v) => !onlyTokens(v),
    use: 'var(--fw-text) or var(--fw-strong)',
  },
  {
    of: /^stroke-width$/,
    raw: (v) => !onlyTokens(v),
    use: 'var(--icon-stroke)',
  },
  {
    of: /^font$/,
    raw: (v) => !onlyTokens(v),
    use: '`inherit`, or the single properties with tokens',
  },
  {
    of: /^(?:padding|margin|scroll-padding|scroll-margin)(?:-.+)?$|^(?:row-|column-)?gap$/,
    raw: rawLength,
    use: 'a space: var(--sp-…) or var(--tile-…)',
  },
  {
    of: /^border(?:-.+)?-radius$/,
    raw: rawLength,
    use: 'a radius: var(--r-…)',
  },
  {
    of: /^(?:border|outline|column-rule)(?:-(?!.*(?:radius|spacing|color|style)$).+)?$|^box-shadow$|^text-shadow$/,
    raw: (v) =>
      rawLength(v) || /(?<![\w-])(?:thin|medium|thick)(?![\w-])/i.test(v),
    use: 'a line width: var(--line-…). The design has no shadows',
  },
  {
    of: /^(?:backdrop-)?filter$/,
    raw: (v) => /drop-shadow\(/i.test(v),
    use: 'nothing: the design has no shadows',
  },
  {
    of: /^(?:transition|animation)(?:-duration|-delay)?$/,
    raw: (v) => (v.match(TIME) ?? []).some((n) => !isZero(n)),
    use: 'a motion: var(--motion-…)',
  },
];

const COLOUR_USE = 'a colour: var(--c-…)';
const kebab = (name) =>
  name.startsWith('--')
    ? name
    : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** What is raw in the value of one CSS property: what to use instead, or nothing. */
export function rawIn(property, value) {
  const name = kebab(property.trim()).replace(/^-(webkit|moz)-/, '');
  const text = value
    .replace(/url\([^)]*\)/gi, ' ')
    .replace(/!important/gi, '')
    .trim();
  const words = text
    .replace(/(["'])(?:(?!\1).)*\1/g, ' ')
    .replace(/--[\w-]+/g, ' ')
    .match(/(?<![\w-])[a-z]+(?![\w(-])/gi);
  const mayBeNamed = COLOUR_PROPERTY.test(name) || name.startsWith('--');
  if (
    HEX.test(text) ||
    COLOUR_FUNCTION.test(text) ||
    (mayBeNamed && words?.some((w) => NAMED.has(w.toLowerCase())))
  ) {
    return COLOUR_USE;
  }
  if (name.startsWith('--')) return undefined;
  return RULES.find((r) => r.of.test(name) && r.raw(text))?.use;
}

/** Text that is written like a value or a rule of CSS. */
const LIKE_CSS =
  /\d(?:px|r?em)\b|\b(?:solid|dashed|dotted|double)\b|gradient\(|[\w-]\s*:[^;{}]*;|\{[^{}]*:[^{}]*\}/;
/** A rule, such as `:host { color: red }`. */
const CSS_RULE = /\{\s*-{0,2}[a-z][\w-]*\s*:[^{}]*\}/;

/**
 * A colour in a string that says nothing about where it goes. `#1482` can be a pull
 * request and `#add` an element, so what is not surely a colour has to be the whole
 * string, or stand where CSS or a class of Tailwind has one.
 */
export function isColour(text) {
  if (/(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(\s*[\d.]/i.test(text))
    return true;
  if (/(?<![\w-])color-mix\(\s*in\s/i.test(text)) return true;
  if (/-\[#[\da-f]{3,8}\]/i.test(text)) return true;
  if (LIKE_CSS.test(text) && HEX.test(text.replace(/url\([^)]*\)/gi, '')))
    return true;
  const whole = text.trim();
  if (/^#(?:[\da-f]{6}|[\da-f]{8})$/i.test(whole)) return true;
  if (/^#[\da-f]{3,4}$/i.test(whole)) return !/^#\d+$/.test(whole);
  return /(?<![\w&/])#(?=[\da-f]*[a-f])(?:[\da-f]{8}|[\da-f]{6})(?![\w-])/i.test(
    text
  );
}

// ── Where to look ─────────────────────────────────────────────────────────
// Each function calls `report(offset, property, value, use)`.

/** The same length, so that every offset stays right. */
const blank = (text) => text.replace(/[^\n]/g, ' ');

/** `text` is a style sheet, or with `inline` only declarations. */
function checkCss(text, report, { scss = false } = {}) {
  let css = text.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (scss) css = css.replace(/(?<![:\w])\/\/[^\n]*/g, blank);
  // A `;` or `{` inside of quotes or brackets ends nothing.
  let start = 0;
  let depth = 0;
  let quote = '';
  const declaration = (end) => {
    const part = css.slice(start, end);
    const colon = part.indexOf(':');
    if (colon < 0) return;
    const property = part.slice(0, colon).trim();
    if (/^\$[\w-]+$/.test(property)) {
      // A variable of SCSS is a second source as well.
      const use = rawIn(`--${property.slice(1)}`, part.slice(colon + 1));
      if (use) report(start + colon + 1, property, part.slice(colon + 1), use);
      return;
    }
    if (!/^-{0,2}[a-z][\w-]*$/i.test(property)) return;
    const value = part.slice(colon + 1);
    const use = rawIn(property, value);
    if (use) report(start + part.search(/\S/), property, value, use);
  };
  for (let i = 0; i < css.length; i++) {
    const c = css[i];
    if (quote) {
      if (c === '\\') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (depth > 0) continue;
    else if (c === '{' && css[i - 1] !== '#') start = i + 1;
    else if (c === ';' || c === '}') {
      declaration(i);
      start = i + 1;
    }
  }
  declaration(css.length);
}

/** Attributes that are style in SVG and old HTML, `bgcolor` among them. */
const STYLE_ATTRIBUTE =
  /^(?:fill|stroke|(?:stop-|flood-|lighting-|bg)?color|stroke-width|font-(?:size|family|weight))$/;
/** Their value is an address or a name. */
const NO_COLOUR_ATTRIBUTE = /^(?:.*href|src|id|for|routerlink|fragment|d)$/i;

const EXPRESSION = 'x.tsx';
const parse = (name, text) =>
  ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);

/** The start of a declaration that an interpolation is part of. */
const DECLARATION_START = /([\w-]+)\s*:[^:;]*$/;

/** An expression of an Angular binding. `check` gets the node. */
function inExpression(text, offset, report, check) {
  const source = parse(EXPRESSION, `(${text})`);
  check(source, (at, ...rest) => report(offset + Math.max(0, at - 1), ...rest));
}

function checkHtml(text, report) {
  const html = text.replace(/<!--[\s\S]*?-->/g, blank);
  const rest = html.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,
    (all, open, css, close, at) => {
      const shift = at + open.length;
      checkCss(css, (o, ...found) => report(shift + o, ...found));
      return open + blank(css) + close;
    }
  );
  for (const m of rest.matchAll(/@let\s+[\w$]+\s*=([^;]*);/g)) {
    inExpression(
      m[1],
      m.index + m[0].length - m[1].length - 1,
      report,
      checkStrings
    );
  }
  const tags = /<[a-z][\w:-]*((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi;
  const attributes = /([^\s=>"'/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  for (const tag of rest.matchAll(tags)) {
    const first = tag.index + tag[0].indexOf(tag[1]);
    for (const a of tag[1].matchAll(attributes)) {
      const name = a[1].toLowerCase();
      const value = a[2] ?? a[3] ?? a[4];
      const quoted = a[4] === undefined ? 1 : 0;
      const at = first + a.index + a[0].length - value.length - quoted;
      const here = (o, ...found) => report(at + o, ...found);
      const bound = /^\[(?:attr\.)?(.+)\]$/.exec(a[1]);
      if (name === 'style') {
        const css = value.replace(
          /\{\{([\s\S]*?)\}\}/g,
          (all, inside, start) => {
            const property = DECLARATION_START.exec(value.slice(0, start))?.[1];
            inExpression(inside, at + start + 2, report, (node, tell) =>
              checkStyleValue(node, property ?? 'color', tell)
            );
            // What comes out of it counts as a number: `{{ n }}px` is a raw length.
            return '1'.padStart(all.length);
          }
        );
        checkCss(css, here);
      } else if (bound && /^style\./.test(bound[1])) {
        const [, property, unit] = bound[1].split('.');
        inExpression(value, at, report, (node, tell) =>
          checkStyleValue(node, property, tell, unit)
        );
      } else if (bound && /^(?:style|ngStyle)$/.test(bound[1])) {
        inExpression(value, at, report, checkStyleObjects);
      } else if (STYLE_ATTRIBUTE.test(bound ? kebab(bound[1]) : name)) {
        const property = bound ? kebab(bound[1]) : name;
        if (bound) {
          inExpression(value, at, report, (node, tell) =>
            checkStyleValue(node, property, tell)
          );
        } else {
          const use = rawIn(property, value);
          if (use) report(at, property, value, use);
        }
      } else if (NO_COLOUR_ATTRIBUTE.test(bound ? bound[1] : name)) {
        continue;
      } else if (isColour(value)) {
        report(at, a[1], value, COLOUR_USE);
      } else if (bound || name.startsWith('(')) {
        inExpression(value, at, report, checkStrings);
      }
    }
  }
}

/** The text of a string or a template, where `${…}` counts as a number. */
function textOf(node) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isTemplateExpression(node)) {
    return (
      node.head.text +
      node.templateSpans.map((s) => `1${s.literal.text}`).join('')
    );
  }
  return undefined;
}

/**
 * Every string and number in the value of a style property. `unit` is the one in the
 * name of an Angular binding, such as `ms` in `[style.animation-duration.ms]`.
 */
function checkStyleValue(node, property, report, unit) {
  const name = kebab(property);
  // React adds `px` to a number, except where the property has no unit.
  const withUnit = (n) => `${n}${unit ?? (/weight$/.test(name) ? '' : 'px')}`;
  const visit = (n) => {
    const text = textOf(n);
    if (text !== undefined) {
      const use = rawIn(name, unit ? withUnit(text) : text);
      if (use) report(n.getStart(), name, text, use);
      n.templateSpans?.forEach((s) => visit(s.expression));
      return;
    }
    if (ts.isNumericLiteral(n)) {
      const use = Number(n.text) !== 0 && rawIn(name, withUnit(n.text));
      if (use) report(n.getStart(), name, withUnit(n.text), use);
      return;
    }
    // In `a === 'red' ? …` the string is compared, not used.
    if (ts.isConditionalExpression(n)) {
      visit(n.whenTrue);
      visit(n.whenFalse);
      return;
    }
    if (ts.isBinaryExpression(n) && /^[=!<>]/.test(n.operatorToken.getText()))
      return;
    ts.forEachChild(n, visit);
  };
  visit(node);
}

const nameOf = (n) =>
  n && (ts.isIdentifier(n) || ts.isStringLiteralLike(n)) ? n.text : undefined;

/** `{ color: 'red', 'font-size.px': 12 }` or 'color: red', wherever it is below. */
function checkStyleObjects(node, report) {
  const visit = (n) => {
    if (textOf(n)?.includes(':')) {
      embedded(n, report, checkCss);
      return;
    }
    if (ts.isPropertyAssignment(n)) {
      const name = nameOf(n.name);
      if (name) {
        const [property, unit] = name.split('.');
        checkStyleValue(n.initializer, property, report, unit);
        return;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
}

/** Strings that are colours, wherever they go. */
function checkStrings(node, report) {
  const visit = (n) => {
    const text = textOf(n);
    if (text !== undefined) checkText(n, text, report);
    ts.forEachChild(n, visit);
  };
  visit(node);
}

/** HTML that has style in it, as for `innerHTML`. */
const STYLED_HTML =
  /<[a-z][^<>]*\s(?:style|fill|stroke|color|bgcolor|stroke-width|font-[a-z]+)\s*=/i;

/** A string that nothing says the use of: HTML, CSS, or a colour. */
function checkText(node, text, report) {
  if (STYLED_HTML.test(text)) embedded(node, report, checkHtml);
  else if (CSS_RULE.test(text)) embedded(node, report, checkCss);
  else if (isColour(text)) report(node.getStart(), 'text', text, COLOUR_USE);
}

/** A literal whose text is a template or a style sheet, at its place in the file. */
function embedded(node, report, check) {
  const visit = (n) => {
    if (textOf(n) !== undefined) {
      // The source text and not the value: then an offset is an offset.
      const start = n.getStart();
      let text = n.getText();
      for (const { expression: e } of n.templateSpans ?? []) {
        const [from, to] = [e.getFullStart() - start - 2, e.end - start + 1];
        text = text.slice(0, from) + '1'.padStart(to - from) + text.slice(to);
      }
      check(text.slice(1, -1), (at, ...rest) =>
        report(start + 1 + at, ...rest)
      );
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(node);
}

/** What gets the selector of an element, or the part of an address after `#`. */
const TAKES_SELECTOR =
  /^(?:querySelector(?:All)?|closest|matches|getElementById|locator)$/;
const SELECTOR_NAME = /^(?:id|.*Id|.*[sS]elector|fragment|anchor|hash|href)$/;

const lastName = (n) =>
  ts.isPropertyAccessExpression(n) ? n.name.text : nameOf(n);

function checkScript(file, text, report) {
  const source = parse(file, text);

  /** `property` of an element gets `value`, whatever the way there is called. */
  const setStyle = (property, value, unit) => {
    if (property === 'cssText' || property === 'style')
      return embedded(value, report, checkCss);
    return checkStyleValue(value, property, report, unit);
  };

  /** `[style.x.px]` or `style.x` as the name of a binding. */
  const bindingOf = (name) =>
    /^\[?(?:style\.([\w-]+)(?:\.(\w+))?|attr\.([\w-]+))\]?$/.exec(name ?? '');

  /** `element.style.color` or `element.style['color']` on the left of `=`. */
  const styleOnLeft = (n) => {
    if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) {
      if (!/(?:^|\.)style!?$/.test(n.expression.getText())) return undefined;
      return ts.isPropertyAccessExpression(n)
        ? n.name.text
        : nameOf(n.argumentExpression);
    }
    return undefined;
  };

  function checkCall(n) {
    const name = lastName(n.expression);
    const args = [...n.arguments];
    if (TAKES_SELECTOR.test(name ?? '')) {
      args.slice(1).forEach(visit);
      visit(n.expression);
      return true;
    }
    // setProperty('color', …), setStyle(element, 'color', …) of Renderer2
    const at = { setProperty: 0, setStyle: 1 }[name];
    if (at !== undefined && args.length > at + 1) {
      setStyle(nameOf(args[at]) ?? 'color', args[at + 1]);
      return true;
    }
    if (name === 'setAttribute' && args.length > 1) {
      const [attribute, value] = args.slice(-2);
      const property = nameOf(attribute) ?? '';
      if (property !== 'style' && !STYLE_ATTRIBUTE.test(property)) return false;
      setStyle(property, value);
      return true;
    }
    return false;
  }

  /** `@HostBinding('style.color') name = 'red'`, or a getter that returns it. */
  function checkHostBinding(n) {
    const call = ts
      .getDecorators(n)
      ?.map((d) => d.expression)
      .find(
        (e) =>
          ts.isCallExpression(e) && lastName(e.expression) === 'HostBinding'
      );
    const bound = nameOf(call?.arguments[0]);
    if (bound === 'style') {
      const all = n.initializer ?? n.body;
      if (all) checkStyleObjects(all, report);
      return true;
    }
    const m = bindingOf(bound);
    if (!m || (m[3] && !STYLE_ATTRIBUTE.test(m[3]))) return false;
    const value = n.initializer ?? n.body;
    if (value) setStyle(m[1] ?? m[3], value, m[2]);
    return true;
  }

  const visit = (n) => {
    if (ts.isJsxAttribute(n) && n.initializer) {
      const name = n.name.getText();
      if (name === 'style') return checkStyleObjects(n.initializer, report);
      if (STYLE_ATTRIBUTE.test(kebab(name)))
        return checkStyleValue(n.initializer, kebab(name), report);
      if (NO_COLOUR_ATTRIBUTE.test(name)) return undefined;
    }
    if (ts.isPropertyAssignment(n)) {
      const name = nameOf(n.name) ?? '';
      const inDecorator = ts.isDecorator(n.parent?.parent?.parent ?? n);
      if (inDecorator && name === 'template')
        return embedded(n.initializer, report, checkHtml);
      if (inDecorator && name === 'styles')
        return embedded(n.initializer, report, checkCss);
      const host = name.startsWith('[') && bindingOf(name);
      const text = textOf(n.initializer);
      if (host && text !== undefined) {
        const at = n.initializer.getStart() + 1;
        return inExpression(text, at, report, (node, tell) =>
          checkStyleValue(node, host[1] ?? host[3], tell, host[2])
        );
      }
      if (name === 'style' && text !== undefined)
        return embedded(n.initializer, report, checkCss);
    }
    if (
      (ts.isPropertyAssignment(n) || ts.isVariableDeclaration(n)) &&
      SELECTOR_NAME.test(nameOf(n.name) ?? '') &&
      n.initializer &&
      ts.isStringLiteralLike(n.initializer)
    )
      return undefined;
    if (
      (ts.isPropertyDeclaration(n) || ts.isGetAccessor(n)) &&
      checkHostBinding(n)
    )
      return undefined;
    if (ts.isTaggedTemplateExpression(n)) {
      const tag = n.tag.getText();
      const check = /^(?:html|svg)$/.test(tag)
        ? checkHtml
        : /^(?:css|keyframes|createGlobalStyle|styled\b.*)$/.test(tag) &&
          checkCss;
      if (check) {
        embedded(n.template, report, check);
        n.template.templateSpans?.forEach((s) => visit(s.expression));
        return undefined;
      }
    }
    if (
      ts.isBinaryExpression(n) &&
      /^(?:\|\||&&|\?\?)?=$/.test(n.operatorToken.getText()) &&
      styleOnLeft(n.left)
    )
      return setStyle(styleOnLeft(n.left), n.right);
    if (ts.isCallExpression(n) && checkCall(n)) return undefined;
    const literal = textOf(n);
    if (literal !== undefined) {
      checkText(n, literal, report);
      n.templateSpans?.forEach((s) => visit(s.expression));
      return undefined;
    }
    return ts.forEachChild(n, visit);
  };
  visit(source);
}

export const READERS = {
  '.css': (_file, text, report) => checkCss(text, report),
  '.scss': (_file, text, report) => checkCss(text, report, { scss: true }),
  '.less': (_file, text, report) => checkCss(text, report, { scss: true }),
  '.html': (_file, text, report) => checkHtml(text, report),
  ...Object.fromEntries(
    ['.ts', '.mts', '.tsx', '.js', '.mjs', '.jsx'].map((ext) => [
      ext,
      checkScript,
    ])
  ),
};

/** Every raw value in one file: `{ line, column, property, value, use }`. */
export function rawValues(file, text) {
  const lines = text.split('\n');
  const reason = /tokens-ok:\s*[a-z]/i;
  const excused = (line) =>
    reason.test(lines[line - 1]) ||
    // Above it only on a line of its own.
    (/^\s*(?:\/[/*]|\*|<!--|\{\/\*)/.test(lines[line - 2] ?? '') &&
      reason.test(lines[line - 2]));
  const found = [];
  READERS[extname(file)]?.(file, text, (offset, property, value, use) => {
    const before = text.slice(0, offset).split('\n');
    const line = before.length;
    if (excused(line)) return;
    found.push({
      line,
      column: before.at(-1).length + 1,
      property,
      value: value.replace(/\s+/g, ' ').trim(),
      use,
    });
  });
  return found;
}
