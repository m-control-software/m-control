import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { FONTS, type FontId, WEIGHTS } from '@m-control/tokens';

/** `unicode-range`: true when it has the capital A. Without a range, a file is for every letter. */
const isLatin = (range: string) => range === '' || /U\+0+-/i.test(range);

const isStrong = (weight: string) => {
  const [from, to = from] = weight.split(' ').map(Number);
  return from <= WEIGHTS.strong && WEIGHTS.strong <= to;
};

/** None for a sheet that the page may not read. Such a one is of a browser extension and has no font of ours. */
function rulesIn(sheet: CSSStyleSheet): CSSRule[] {
  try {
    return [...sheet.cssRules];
  } catch {
    return [];
  }
}

const nameOf = (family: string) => family.replace(/["']/g, '');

/**
 * Brings the files of a font before anything is shown in it. The styles name each file with
 * `font-display: block`, so a text in a font that is not there is no text at all for three seconds.
 *
 * Not with `document.fonts.load()`. It loads only the files that the letters of its text are in, and a
 * face of the styles that failed once has failed for as long as the page is open: the browser never asks
 * for it again. So these are faces of our own, made from the same rules, and a new one for each try.
 */
@Injectable({ providedIn: 'root' })
export class Fonts {
  private readonly document = inject(DOCUMENT);
  /** By the source of a face. One that failed is not in here any more. */
  private readonly faces = new Map<string, Promise<unknown>>();
  private readonly withName = signal<ReadonlySet<FontId>>(new Set());
  /** The fonts in which their own name can be written. */
  readonly named = this.withName.asReadonly();

  /** Until the texts of a page that was just loaded are drawn, or the files that they wait for have failed. */
  async firstTexts(): Promise<void> {
    // The browser asks for the files of the styles when it lays out the first frame.
    await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
    // jsdom has none.
    await this.document.fonts?.ready;
  }

  /** True when every file of the font is there: both weights, and the letters that Latin alone does not have. */
  load(font: FontId): Promise<boolean> {
    return this.bring(font, () => true);
  }

  /** What the list of the fonts needs: one weight of each, in the letters of their names. */
  async loadNames(): Promise<void> {
    const missing = (Object.keys(FONTS) as FontId[]).filter(
      (font) => !this.named().has(font)
    );
    await Promise.all(
      missing.map(async (font) => {
        const isThere = await this.bring(
          font,
          ({ style }) =>
            isStrong(style.getPropertyValue('font-weight')) &&
            isLatin(style.getPropertyValue('unicode-range'))
        );
        if (isThere) this.withName.update((all) => new Set([...all, font]));
      })
    );
  }

  private async bring(
    font: FontId,
    isNeeded: (rule: CSSFontFaceRule) => boolean
  ): Promise<boolean> {
    // Only the font of the system has none.
    if (FONTS[font].files.length === 0) return true;
    const rules = this.rulesOf(font).filter(isNeeded);
    const all = await Promise.allSettled(rules.map((rule) => this.face(rule)));
    return all.length > 0 && all.every(({ status }) => status === 'fulfilled');
  }

  private rulesOf(font: FontId): CSSFontFaceRule[] {
    return [...this.document.styleSheets]
      .flatMap((sheet) => rulesIn(sheet))
      .filter((rule) => rule instanceof CSSFontFaceRule)
      .filter(
        ({ style }) =>
          nameOf(style.getPropertyValue('font-family')) ===
          nameOf(FONTS[font].family)
      );
  }

  private face({ style, parentStyleSheet }: CSSFontFaceRule) {
    const of = (name: string) => style.getPropertyValue(name);
    const source = of('src').replace(
      /url\("?([^")]+)"?\)/,
      (_all, file: string) =>
        `url("${new URL(file, parentStyleSheet?.href ?? this.document.baseURI).href}")`
    );
    const known = this.faces.get(source);
    if (known) return known;
    // `sizeAdjust` is in Chrome, and not in the types of TypeScript yet.
    const more: FontFaceDescriptors & { sizeAdjust: string } = {
      weight: of('font-weight'),
      unicodeRange: of('unicode-range') || undefined,
      sizeAdjust: of('size-adjust'),
      display: 'block',
    };
    const face = new FontFace(nameOf(of('font-family')), source, more);
    const loading = face.load().then(
      // It counts before the one of the styles, also when that one has failed.
      () => this.document.fonts.add(face),
      (error: unknown) => {
        this.faces.delete(source);
        throw error;
      }
    );
    this.faces.set(source, loading);
    return loading;
  }
}
