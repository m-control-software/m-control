import type { AgentSession } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubState } from '../src/hub/hub';
import { sessionOf, settingsOf } from './fake-hub';
import { openPage, SIGNED_IN, textOf } from './page';

/** The board of the page: what is on it, what changes it, and what does not. */

const NOW = Date.parse('2026-12-30T14:32:00Z');
const S = 1000;
const MIN = 60 * S;
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const SILENT: HubState = { is: 'silent' };
const STRIP: [number, number] = [2560, 720];

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const session = (n: number, more: Partial<AgentSession> = {}) =>
  sessionOf(n, {
    project: `project-${n}`,
    title: `Title ${n}`,
    branch: 'main',
    statusSince: ago(8 * MIN),
    readAt: ago(2 * S),
    ...more,
  });
const many = (count: number, more: Partial<AgentSession> = {}) =>
  Array.from({ length: count }, (_, i) => session(i + 1, more));

/** The page draws with a timer too, and here they all stand still until somebody moves them. */
async function withTimers<T>(work: Promise<T>): Promise<T> {
  let isDone = false;
  void work.then(() => (isDone = true));
  // One that was set while another one ran is due a millisecond later, and not at once.
  for (let ms = 0; !isDone; ms = 1) await vi.advanceTimersByTimeAsync(ms);
  return work;
}

async function board(sessions: AgentSession[], state: HubState = SIGNED_IN) {
  const opened = await withTimers(openPage({ state, size: STRIP }));
  const { page, hub } = opened;
  hub.heard.set(NOW);
  /** Lets the page draw, and the clock run for so long. */
  const pass = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    await withTimers(opened.settle());
  };
  const show = async (all: AgentSession[]) => {
    hub.sessions.set(all);
    await pass();
  };
  await show(sessions);
  const tiles = () => [...page.querySelectorAll<HTMLElement>('mc-tile')];
  return {
    ...opened,
    pass,
    show,
    press: (key: string) => withTimers(opened.press(key)),
    tiles,
    spots: () => [...page.querySelectorAll('.spot')],
    board: () => page.querySelector<HTMLElement>('.board')!,
    statuses: () => tiles().map((tile) => tile.dataset['status']),
    kinds: () => [...new Set(tiles().map((tile) => tile.dataset['density']))],
  };
}

/** How often something on the board changes while `act` runs. */
async function changesOf(target: Node, act: () => Promise<void>) {
  let changes = 0;
  const watch = new MutationObserver((list) => (changes += list.length));
  watch.observe(target, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  await act();
  changes += watch.takeRecords().length;
  watch.disconnect();
  return changes;
}

describe('the bars of the waits', () => {
  it('follow the limits of the hub at once', async () => {
    const { page, hub, pass } = await board([
      session(1, { status: 'awaiting-input', statusSince: ago(15 * MIN) }),
      session(2),
    ]);
    const bars = () =>
      [...page.querySelectorAll<HTMLElement>('.wait')].map((bar) => [
        bar.querySelector('i')!.style.width,
        Math.round(parseFloat(bar.style.getPropertyValue('--wait-mark-at'))),
      ]);
    expect(bars()).toEqual([['50%', 33]]);
    hub.settings.set(settingsOf(20, 60));
    await pass();
    expect(bars()).toEqual([['25%', 33]]);
    hub.settings.set(settingsOf(10, 60));
    await pass();
    expect(bars()).toEqual([['25%', 17]]);
  });
});

describe('the board', () => {
  it('has one tile for each session, in the order of the hub, and a spot for the next ones', async () => {
    const { tiles, spots } = await board(many(3));
    expect(
      tiles().map((tile) => textOf(tile.querySelector('.tile-name')))
    ).toEqual(['project-1', 'project-2', 'project-3']);
    expect(spots()).toHaveLength(5);
    expect(spots().map((spot) => spot.textContent)).toEqual([
      '',
      '',
      '',
      '',
      '',
    ]);
  });

  it('says on a large tile all that it knows, and less on a compact one', async () => {
    const { tiles, show } = await board([session(1)]);
    expect(textOf(tiles()[0])).toBe(
      'Claude · Terminalread 2 s ago project-1 Title 1 main Working Read from the registry8 min'
    );
    await show(many(9));
    expect(textOf(tiles()[0])).toBe('project-1 8 min Title 1 Working');
  });

  it('keeps every tile on its spot when a status changes, and lights the one that waits', async () => {
    const { tiles, show, statuses } = await board(many(4));
    const before = tiles();
    await show(many(4).with(1, session(2, { status: 'awaiting-permission' })));
    expect(tiles()).toEqual(before);
    expect(statuses()).toEqual([
      'working',
      'awaiting-permission',
      'working',
      'working',
    ]);
    expect(tiles().map((tile) => tile.dataset['surface'])).toEqual([
      undefined,
      'need',
      undefined,
      undefined,
    ]);
    const wait = before[1].querySelector<HTMLElement>('.wait i')!;
    expect(wait.style.width).toBe('26%');
    expect(before[0].querySelector('.wait')).toBeNull();
  });

  it('has the tiles of one project closer together, and not over the end of a row', async () => {
    const { tiles } = await board([
      ...many(3, { project: 'tidepool' }),
      session(4, { project: null }),
      ...many(2, { project: null }).map((one, i) => ({
        ...one,
        id: session(5 + i).id,
      })),
    ]);
    // Two that nobody knows are not one project.
    expect(tiles().map((tile) => tile.classList.contains('is-joined'))).toEqual(
      [false, true, true, false, false, false]
    );
  });

  it('counts on by the clock, without a word of the hub', async () => {
    const { tiles, pass } = await board([session(1)]);
    const time = () => textOf(tiles()[0].querySelector('.tile-time'));
    expect(time()).toBe('8 min');
    await pass(MIN);
    expect(time()).toBe('9 min');
    // The machine has slept.
    vi.setSystemTime(NOW + 60 * MIN);
    await pass(S);
    expect(time()).toBe('1 h 08');
  });

  it('changes nothing on a compact tile for a reading that changes no word', async () => {
    const all = many(20);
    const { board: element, show, pass } = await board(all);
    const read = (at: number) =>
      all.map((one) => ({ ...one, readAt: new Date(at).toISOString() }));
    const changes = await changesOf(element(), async () => {
      for (let i = 1; i <= 10; i++) {
        await show(read(NOW + i * S));
        await pass(S);
      }
    });
    expect(changes).toBe(0);
    // And this is how it looks when a word changes.
    expect(
      await changesOf(element(), () =>
        show(all.with(3, session(4, { status: 'idle' })))
      )
    ).toBeGreaterThan(0);
  });

  it('changes one text a second on a large tile: how old its reading is', async () => {
    const { board: element, pass } = await board([session(1)]);
    expect(await changesOf(element(), () => pass(5 * S))).toBe(5);
  });

  it('has no tile in a state in which the hub shows this page nothing', async () => {
    const { tiles, hub, pass, textOf } = await board(many(2));
    for (const state of [
      { is: 'starting' },
      { is: 'full' },
      { is: 'unfit' },
      { is: 'not-signed-in', wasBefore: true },
    ] as const) {
      hub.state.set(state);
      await pass();
      expect(tiles()).toEqual([]);
      if (state.is !== 'starting') expect(textOf('.says')).not.toBe('');
    }
  });

  it('opens its session with a click and with Enter, and a spot without one opens nothing', async () => {
    const { tiles, spots, press, page, hub, pass } = await board([session(1)]);
    const [tile] = tiles();
    expect(tile.getAttribute('role')).toBe('button');
    expect(tile.ariaLabel ?? tile.getAttribute('aria-label')).toContain(
      'project-1, Title 1, main, Working'
    );
    const changes = await changesOf(document.body, async () => {
      for (const spot of spots()) (spot as HTMLElement).click();
      tile.focus();
      await press(' ');
    });
    expect(changes).toBe(0);
    expect(hub.openConversation).not.toHaveBeenCalled();
    for (const open of [() => press('Enter'), async () => tile.click()]) {
      await open();
      await pass();
      expect(hub.openConversation).toHaveBeenLastCalledWith(session(1).id);
      expect(page.querySelector('mc-session')).not.toBeNull();
      await press('Escape');
      await pass();
      expect(page.querySelector('mc-session')).toBeNull();
      expect(document.activeElement).toBe(tile);
    }
  });

  it('is reached with the arrow keys', async () => {
    const { tiles, press } = await board(many(2));
    for (let i = 0; i < 3 && !document.activeElement?.matches('mc-tile'); i++) {
      // jsdom lays nothing out, so each of them is a step to the right.
      for (const [n, one] of [
        ...document.querySelectorAll<HTMLElement>('a, button, mc-tile'),
      ].entries())
        one.getBoundingClientRect = () => new DOMRect(n * 100, 0, 50, 50);
      await press('ArrowRight');
    }
    expect(tiles()).toContain(document.activeElement);
  });
});

describe('more sessions than spots', () => {
  it('has 19 tiles, and says in the last spot how many are not shown', async () => {
    const { tiles, spots } = await board(many(23));
    expect(tiles()).toHaveLength(19);
    expect(spots().map((spot) => textOf(spot))).toEqual([
      '4 not shown None of them needs you.',
    ]);
  });

  it('says when one of them waits, and not while the hub does not answer', async () => {
    const { spots, hub, pass } = await board(
      many(23).with(22, session(23, { status: 'awaiting-input' }))
    );
    expect(textOf(spots()[0])).toBe('4 not shown 1 of them needs you.');
    hub.state.set(SILENT);
    await pass();
    expect(textOf(spots()[0])).toBe('4 not shown');
  });

  it('has a tile for each of 20', async () => {
    const { tiles, spots } = await board(many(20));
    expect(tiles()).toHaveLength(20);
    expect(spots()).toEqual([]);
  });
});

describe('while the hub does not answer', () => {
  it('no tile is lit, each says what it was, and all are back with the hub', async () => {
    const { tiles, hub, pass, statuses } = await board([
      session(1, { status: 'awaiting-permission' }),
      session(2, { status: 'failed' }),
      session(3, { status: 'unknown', statusSince: null }),
    ]);
    const before = tiles();
    hub.state.set(SILENT);
    await pass(3 * MIN);
    expect(tiles()).toEqual(before);
    expect(statuses()).toEqual(['stale', 'stale', 'unknown']);
    expect(document.querySelectorAll('.tile[data-surface]')).toHaveLength(0);
    expect(document.querySelectorAll('.wait')).toHaveLength(0);
    expect(textOf(before[0])).toBe(
      'Claude · Terminalread 3 min ago project-1 Title 1 main No reading Last seen: needs permission3 min'
    );
    hub.state.set(SIGNED_IN);
    await pass();
    expect(tiles()).toEqual(before);
    expect(statuses()).toEqual(['awaiting-permission', 'failed', 'unknown']);
    expect(before[0].dataset['surface']).toBe('need');
    expect(textOf(before[0])).toContain(
      'Needs permission Answer in the terminal'
    );
  });

  it('a compact tile says it in the place of the label and the title', async () => {
    const { tiles, hub, pass } = await board(
      many(9).with(
        0,
        session(1, { status: 'awaiting-permission', profile: 'work' })
      )
    );
    expect(tiles()[0].querySelector('.tile-title')?.textContent).toBe(
      'work · Title 1'
    );
    hub.state.set(SILENT);
    await pass(MIN);
    expect(textOf(tiles()[0])).toBe(
      'project-1 1 min Was: Permission No reading'
    );
    expect(
      tiles()[0].querySelector('.tile-title')?.matches('[data-user]')
    ).toBe(false);
  });
});

describe('the time while the hub does not answer', () => {
  it('goes on from its own, older one on a tile that was not read before', async () => {
    const old = { statusSince: ago(9 * MIN), readAt: ago(9 * MIN) };
    const { tiles, hub, pass } = await board([
      session(1),
      session(2, { ...old, status: 'stale', lastStatus: 'working' }),
    ]);
    const times = () =>
      tiles().map((tile) => textOf(tile.querySelector('.tile-time')));
    expect(times()).toEqual(['8 min', '9 min']);
    hub.state.set(SILENT);
    await pass(3 * MIN);
    expect(times()).toEqual(['3 min', '12 min']);
    expect(textOf(tiles()[1].querySelector('.tile-from'))).toContain(
      'read 12 min ago'
    );
  });

  it('is the same in the lane and on every tile that was read, at every moment', async () => {
    const { tiles, hub, pass, textOf: textIn } = await board(many(2));
    // The page finds out some time after the last word of the hub, and between two of its ticks.
    await pass(1300);
    hub.state.set(SILENT);
    await pass();
    const seen = new Set<string>();
    for (let i = 0; i < 260; i++) {
      const lane = /, for (.+?)\. The board/.exec(textIn('.gone')!)?.[1];
      for (const tile of tiles())
        expect(textOf(tile.querySelector('.tile-time'))).toBe(lane);
      seen.add(lane!);
      await pass(250);
    }
    // Every second is there, and then the minute.
    expect([...seen].slice(0, 3)).toEqual(['1 s', '2 s', '3 s']);
    expect(seen.size).toBe(60);
    expect(seen).toContain('1 min');
  });
});

describe('a tile that has the focus, and whose session goes', () => {
  /** Where the focus is: the number of a tile, or what else has it. */
  const focused = (tiles: HTMLElement[]) => {
    const at = tiles.indexOf(document.activeElement as HTMLElement);
    return at < 0 ? document.activeElement?.localName : at;
  };

  it.each([
    ['the first', 0, 0],
    ['one in the middle', 1, 1],
    ['the last', 3, 2],
  ])('gives it to a neighbour: %s', async (_name, gone, next) => {
    const all = many(4);
    const { tiles, show } = await board(all);
    tiles()[gone].focus();
    await show(all.toSpliced(gone, 1));
    expect(focused(tiles())).toBe(next);
  });

  it('gives it to the last tile when it is one of those without a spot now', async () => {
    const { tiles, show } = await board(many(20));
    tiles()[19].focus();
    await show(many(21));
    expect(focused(tiles())).toBe(18);
  });

  it('gives it to the board when there is no tile left', async () => {
    const { tiles, hub, show, pass } = await board(many(2));
    tiles()[1].focus();
    await show([]);
    expect(focused([])).toBe('mc-board');
    await show(many(2));
    tiles()[1].focus();
    hub.state.set({ is: 'full' });
    await pass();
    expect(focused([])).toBe('mc-board');
  });

  it('keeps it when only the order is another one, or another session goes', async () => {
    const all = many(4);
    const { tiles, show } = await board(all);
    const tile = tiles()[0];
    tile.focus();
    await show([all[1], all[2], all[0], all[3]]);
    expect(document.activeElement).toBe(tile);
    await show([all[2], all[0], all[3]]);
    expect(document.activeElement).toBe(tile);
  });

  it('takes it from nobody else', async () => {
    const all = many(3);
    const { show, page } = await board(all);
    page.querySelector<HTMLElement>('a[href]')!.focus();
    await show(all.slice(1));
    await show([]);
    expect(document.activeElement?.localName).toBe('a');
    (document.activeElement as HTMLElement).blur();
    await show(all);
    await show(all.slice(1));
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the kind of tile', () => {
  it('changes at once on a board that nobody touches', async () => {
    const { kinds, show } = await board(many(8));
    expect(kinds()).toEqual(['large']);
    await show(many(9));
    expect(kinds()).toEqual(['compact']);
    await show(many(8));
    expect(kinds()).toEqual(['large']);
  });

  it.each(['pointermove', 'pointerdown', 'wheel', 'scroll', 'keydown'])(
    'waits for ten seconds without a %s, and the board scrolls until then',
    async (type) => {
      const { kinds, show, board: element, pass, tiles } = await board(many(8));
      const touch = () =>
        tiles()[0].dispatchEvent(new Event(type, { bubbles: true }));
      const isScrolling = () => element().classList.contains('is-scrolling');
      touch();
      await show(many(9));
      expect(kinds()).toEqual(['large']);
      expect(tiles()).toHaveLength(9);
      expect(isScrolling()).toBe(true);
      await pass(9 * S);
      touch();
      await pass(9 * S);
      expect(kinds()).toEqual(['large']);
      await pass(S);
      expect(kinds()).toEqual(['compact']);
      expect(isScrolling()).toBe(false);
    }
  );

  it('changes with the window at once, also under a finger', async () => {
    const { kinds, tiles, layout, pass } = await board(many(8));
    tiles()[0].dispatchEvent(new Event('pointermove', { bubbles: true }));
    layout.sizes.board = [128, 73];
    layout.resized();
    await pass();
    expect(kinds()).toEqual(['compact']);
  });

  it('changes with the window before the observers of its size have told', async () => {
    const { board: element, layout } = await board(many(20));
    layout.sizes.board = [128, 73];
    // Chrome can tell them a frame later, and this frame would show the board of the window before.
    window.dispatchEvent(new Event('resize'));
    expect(element().style.getPropertyValue('--columns')).toBe('3');
    expect(element().classList.contains('is-scrolling')).toBe(true);
  });

  it('counts the columns without the scroll bar, and loses the bar when there is room', async () => {
    const { board: element, layout, pass } = await board(many(20));
    const columns = () => element().style.getPropertyValue('--columns');
    // Three columns of 38 have room beside no bar of 4.
    layout.sizes.bar = 4;
    layout.sizes.board = [117, 73];
    layout.resized();
    await pass();
    layout.resized();
    await pass();
    expect(columns()).toBe('2');
    layout.sizes.board = [272.5, 98];
    layout.resized();
    await pass();
    expect(columns()).toBe('5');
    expect(element().classList.contains('is-scrolling')).toBe(false);
  });
});

describe('a tile that starts to wait', () => {
  const waiting = session(1, { status: 'awaiting-input' });
  const isNew = () => document.querySelectorAll('.tile.is-new').length;

  it('pulses until its animation ends, and not again for the next word', async () => {
    const { show, tiles, pass } = await board([session(1)]);
    expect(isNew()).toBe(0);
    await show([waiting]);
    expect(isNew()).toBe(1);
    await show([{ ...waiting, readAt: ago(0) }]);
    expect(isNew()).toBe(1);
    tiles()[0].dispatchEvent(new Event('animationend'));
    await pass();
    expect(isNew()).toBe(0);
    await show([{ ...waiting, status: 'awaiting-permission' }]);
    expect(isNew()).toBe(0);
  });

  it('does not pulse when the page is opened, or when the hub is back', async () => {
    const { hub, pass } = await board([waiting]);
    expect(isNew()).toBe(0);
    hub.state.set(SILENT);
    await pass(MIN);
    hub.state.set(SIGNED_IN);
    await pass();
    expect(isNew()).toBe(0);
  });
});

describe('a text that has no room', () => {
  const LONG = 'quillbase-document-renderer-service';
  const nameOf = (tile: Element) =>
    tile.querySelector<HTMLElement>('.tile-name')!;

  it('of the user loses its middle, and says so', async () => {
    const { tiles, layout, pass } = await board([
      session(1, { project: LONG }),
    ]);
    const name = nameOf(tiles()[0]);
    expect(name.textContent).toBe(LONG);
    expect(name.dataset['full']).toBeUndefined();
    layout.sizes.rooms['.tile-name'] = 22;
    layout.resized();
    await pass();
    expect(name.textContent).toBe('quillbase-doc…-service');
    expect(name.dataset['full']).toBe(LONG);
    layout.sizes.rooms['.tile-name'] = 35;
    layout.resized();
    expect(name.textContent).toBe(LONG);
    expect(name.dataset['full']).toBeUndefined();
  });

  it('of the page gets its short form', async () => {
    const { tiles, layout } = await board([
      session(1, {
        status: 'awaiting-permission',
        verified: false,
        agent: 'grok-build',
        project: null,
      }),
      session(2, { status: 'stale', lastStatus: 'awaiting-permission' }),
    ]);
    layout.sizes.rooms['.tile-fit'] = 14;
    layout.resized();
    const texts = tiles().map((tile) =>
      [...tile.querySelectorAll('.tile-fit')].map((one) => one.textContent)
    );
    expect(texts[0].slice(0, 2)).toEqual(['Grok Build', 'No name']);
    expect(texts[0][3]).toBe('Permission?');
    expect(texts[1].at(-1)).toBe('Was: Permission');
  });

  it('is measured again in another font, and for thinner letters', async () => {
    const { tiles, layout, show, pass } = await board([
      session(1, { project: LONG }),
    ]);
    const name = nameOf(tiles()[0]);
    layout.sizes.room = 40;
    layout.resized();
    expect(name.textContent).toBe(LONG);
    // No place gets another width by that.
    layout.sizes.letter = 2;
    layout.resized('.ruler-letters');
    expect(name.textContent).toHaveLength(20);
    layout.sizes.letter = 1;
    await show([session(1, { project: LONG, status: 'idle' })]);
    await pass();
    expect(name.textContent).toBe(LONG);
  });
});

describe('the label of a profile', () => {
  it.each([
    ['large', 8],
    ['compact', 9],
  ])('is in the line of the title of a %s tile', async (density, count) => {
    const { tiles } = await board(
      many(count)
        .with(0, session(1, { profile: 'work' }))
        .with(1, session(2, { profile: 'work', title: null }))
        .with(2, session(3, { title: null }))
    );
    expect(tiles()[0].dataset['density']).toBe(density);
    const lines = tiles()
      .slice(0, 4)
      .map((tile) => tile.querySelector('.tile-title')?.textContent);
    expect(lines).toEqual(['work · Title 1', 'work', '\u200b', 'Title 4']);
  });
});

describe('the names in full', () => {
  const LONG = 'quillbase-document-renderer-service';
  /** The project and the title are cut, and the branch is not. */
  async function withCut() {
    const opened = await board([
      session(1, {
        project: LONG,
        profile: 'work',
        title: 'A title with no room at all',
      }),
      session(2),
    ]);
    const { layout, page, pass } = opened;
    layout.sizes.rooms = { '.tile-name': 20, '.tile-title': 20 };
    layout.resized();
    await pass();
    const send = async (at: Element, type: string, pointerType = 'mouse') => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      at.dispatchEvent(Object.assign(event, { pointerType }));
      await pass();
    };
    return {
      ...opened,
      send,
      tip: () => page.querySelector<HTMLElement>('[role=tooltip]'),
      names: () =>
        [...page.querySelectorAll('[role=tooltip] p')].map(
          (one) => one.textContent
        ),
    };
  }
  /** Only a real browser knows what the focus came from. */
  const asFocusVisible = (tile: HTMLElement, isIt: boolean) => {
    const matches = tile.matches.bind(tile);
    vi.spyOn(tile, 'matches').mockImplementation((selector: string) =>
      selector === ':focus-visible' ? isIt : matches(selector)
    );
  };

  it('are shown under the mouse, only those that are cut, and go with it', async () => {
    const { tiles, send, tip, names } = await withCut();
    const [first, second] = tiles();
    await send(first.querySelector('.tile-status')!, 'pointerover');
    expect(names()).toEqual([LONG, 'work · A title with no room at all']);
    expect(first.getAttribute('aria-describedby')).toBe(tip()!.id);
    await send(first, 'pointerout');
    expect(tip()).toBeNull();
    expect(first.hasAttribute('aria-describedby')).toBe(false);
    await send(second, 'pointerover');
    expect(tip()).toBeNull();
  });

  it('are not shown for a finger', async () => {
    const { tiles, send, tip } = await withCut();
    const [tile] = tiles();
    asFocusVisible(tile, false);
    await send(tile, 'pointerover', 'touch');
    tile.focus();
    await send(tile, 'pointerout', 'touch');
    expect(tip()).toBeNull();
  });

  it('are shown with the focus of the keyboard, and stay when the board scrolls to it', async () => {
    const { tiles, send, tip, names, board: element } = await withCut();
    asFocusVisible(tiles()[0], true);
    tiles()[0].focus();
    await send(element(), 'scroll');
    expect(names()).toHaveLength(2);
    tiles()[1].focus();
    await send(element(), 'scroll');
    expect(tip()).toBeNull();
  });

  it('go when the board scrolls under the mouse', async () => {
    const { tiles, send, tip, board: element } = await withCut();
    await send(tiles()[0], 'pointerover');
    expect(tip()).not.toBeNull();
    await send(element(), 'scroll');
    expect(tip()).toBeNull();
  });

  it('go with Esc, which does nothing else then', async () => {
    const { tiles, send, tip, press } = await withCut();
    await send(tiles()[0], 'pointerover');
    expect((await press('Escape')).defaultPrevented).toBe(true);
    expect(tip()).toBeNull();
    expect((await press('Escape')).defaultPrevented).toBe(false);
  });

  it('go when the session is gone, or its name is not cut any more', async () => {
    const { tiles, send, tip, show } = await withCut();
    await send(tiles()[0], 'pointerover');
    await show([session(1, { title: 'Short' }), session(2)]);
    expect(tip()).toBeNull();
    await show([session(1, { project: LONG }), session(2)]);
    await send(tiles()[0], 'pointerover');
    expect(tip()).not.toBeNull();
    await show([session(2)]);
    expect(tip()).toBeNull();
  });
});
