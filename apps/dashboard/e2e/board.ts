import { type CDPSession, type Page, expect } from '@playwright/test';

/** Longer than the hold of 350 ms. */
export const HOLD = 450;
/** A library may leave a hidden copy of a tile in its old spot. */
export const TILE = '.board > .tile:not([aria-hidden=true])';
export const LIFTED = `${TILE}.lifted`;
export const COLUMNS: Record<number, number> = { 8: 4, 12: 6, 20: 5 };

type Point = { x: number; y: number };

export async function openBoard(page: Page, query = ''): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForSelector('.tile');
  await page.evaluate(() => document.fonts.ready);
}

/** What is in each spot: the id of a session, or '-'. */
export const order = (page: Page): Promise<string[]> =>
  page.$$eval('.board > .tile:not([aria-hidden=true]), .board > .spot', (all) =>
    all.map((el) => (el as HTMLElement).dataset.id ?? '-')
  );

export const opened = async (page: Page): Promise<string> =>
  ((await page.locator('.opened').textContent()) ?? '').trim();

/** The middle of a spot, from the board alone: a tile may be on its way. */
export async function middle(
  page: Page,
  spot: number,
  size = 8
): Promise<Point> {
  const box = (await page.locator('.board').boundingBox())!;
  const columns = COLUMNS[size];
  const rows = size / columns;
  return {
    x: box.x + (((spot % columns) + 0.5) * box.width) / columns,
    y: box.y + ((Math.floor(spot / columns) + 0.5) * box.height) / rows,
  };
}

/** Fingers, through the input pipeline of the browser. */
export class Touch {
  private readonly down = new Map<number, Point>();

  private constructor(
    private readonly cdp: CDPSession,
    private readonly page: Page
  ) {}

  static async on(page: Page): Promise<Touch> {
    return new Touch(await page.context().newCDPSession(page), page);
  }

  private send(
    type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel',
    points = this.down
  ): Promise<unknown> {
    return this.cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: [...points].map(([id, p]) => ({ id, ...p })),
    });
  }

  async start(p: Point, id = 1): Promise<void> {
    this.down.set(id, p);
    await this.send('touchStart');
  }

  async move(to: Point, id = 1, steps = 8): Promise<void> {
    const from = this.down.get(id)!;
    for (let i = 1; i <= steps; i++) {
      this.down.set(id, {
        x: from.x + ((to.x - from.x) * i) / steps,
        y: from.y + ((to.y - from.y) * i) / steps,
      });
      await this.send('touchMove');
      await this.page.waitForTimeout(16);
    }
  }

  async end(id = 1): Promise<void> {
    // The points of a touchEnd are the fingers that leave.
    const leaves = new Map([[id, this.down.get(id)!]]);
    this.down.delete(id);
    await this.send('touchEnd', leaves);
  }

  async cancel(): Promise<void> {
    this.down.clear();
    await this.send('touchCancel');
  }

  async tap(p: Point): Promise<void> {
    await this.start(p);
    await this.page.waitForTimeout(60);
    await this.end();
  }

  /** Holds until the tile is lifted, then moves to another spot. */
  async dragTo(from: Point, to: Point): Promise<void> {
    await this.start(from);
    await this.page.waitForTimeout(HOLD);
    await this.move(to);
  }
}

/** Nothing is being dragged, and the board had time to settle. */
export async function settled(page: Page): Promise<void> {
  await expect(page.locator(LIFTED)).toHaveCount(0);
  await expect(page.locator('.cell.to')).toHaveCount(0);
  await page.waitForTimeout(350);
}

export function swapped(list: string[], a: number, b: number): string[] {
  const next = [...list];
  next[a] = list[b];
  next[b] = list[a];
  return next;
}

export function inserted(list: string[], from: number, to: number): string[] {
  const rest = list.filter((_, i) => i !== from);
  return [...rest.slice(0, to), list[from], ...rest.slice(to)];
}

/** The tiles, without the lifted one, that something else covers at their centre. */
export async function hidden(page: Page): Promise<string[]> {
  // Otherwise elementFromPoint looks through the cells.
  const style = await page.addStyleTag({
    content: '.cell { pointer-events: auto !important; }',
  });
  const covered = await page.$$eval(`${TILE}:not(.lifted)`, (tiles) =>
    tiles
      .filter((tile) => {
        const b = tile.getBoundingClientRect();
        // Most cells are clear. What counts is the first thing that is not.
        const top = document
          .elementsFromPoint(b.x + b.width / 2, b.y + b.height / 2)
          .find(
            (el) =>
              el.closest('.tile') ||
              /^rgb\(/.test(getComputedStyle(el).backgroundColor)
          );
        return top?.closest('.tile') !== tile;
      })
      .map((tile) => (tile as HTMLElement).dataset.id ?? '')
  );
  await style.evaluate((el) => (el as Element).remove());
  return covered;
}
