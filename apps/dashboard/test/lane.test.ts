import type { AgentSession, SessionStatus } from '@m-control/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HubState } from '../src/hub/hub';
import { laneWords } from '../src/lane/words';
import { sessionOf } from './fake-hub';
import { openPage, SIGNED_IN, textOf } from './page';

/** What the top of the lane says about all sessions together. */

/** One session for each status, in a project of its own unless it names one: "gantry: stale". */
const sessions = (...all: string[]) =>
  all.map((one, i) => {
    const [status, project] = one.split(': ').reverse();
    return sessionOf(i, {
      status: status as SessionStatus,
      project: project ?? `project-${i}`,
      title: `Title ${i}`,
    });
  });
const says = (...all: string[]) => laneWords(sessions(...all));

describe('laneWords', () => {
  it('counts who waits, and how many of all are read clearly', () => {
    expect(
      says(
        'awaiting-permission',
        'working',
        'awaiting-input',
        'done',
        'stale',
        'idle',
        'unknown',
        'failed'
      )
    ).toEqual({
      waiting: 2,
      head: 'need you',
      more: ['6 of 8 read clearly'],
    });
    expect(says('awaiting-input', 'ended')).toEqual({
      waiting: 1,
      head: 'needs you',
      more: ['2 of 2 read clearly'],
    });
  });

  it('says that nothing needs you, and what the others do', () => {
    expect(
      says('idle', 'working', 'done', 'working', 'failed', 'starting')
    ).toEqual({
      waiting: 0,
      head: 'Nothing needs you',
      more: [
        '2 working, 1 starting, 1 idle, 1 done, 1 failed. 6 of 6 read clearly.',
      ],
    });
    expect(says('ended').more).toEqual(['1 of 1 read clearly.']);
  });

  it.each<[string[], string]>([
    [['moss: unknown'], 'moss cannot say if it waits. Look there yourself.'],
    [
      ['moss: unknown', 'gantry: stale'],
      'moss and gantry cannot say if they wait. Look there yourself.',
    ],
    [
      ['moss: unknown', 'gantry: stale', 'gantry: idle'],
      'moss and gantry (Title 2) cannot say if they wait. Look there yourself.',
    ],
    [
      ['gantry: stale', 'moss: unknown', 'gantry: stale', 'reef: stale'],
      'gantry (2), moss and reef cannot say if they wait. Look there yourself.',
    ],
  ])('names who cannot say if it waits: %j', (unclear, more) => {
    const { head, more: lines } = says('working', ...unclear);
    expect(head).toBe('Nothing needs you');
    expect(lines.at(-1)).toBe(more);
  });

  it('has a word for a project without a name', () => {
    const [clear, one] = sessions('working', 'stale');
    const { more } = laneWords([clear, { ...one, project: null, title: null }]);
    expect(more.at(-1)).toMatch(/^A session without a name cannot say/);
    const { more: two } = laneWords([
      clear,
      ...sessions('stale', 'stale', 'stale', 'unknown').map((unclear) => ({
        ...unclear,
        project: null,
      })),
    ]);
    expect(two.at(-1)).toMatch(/^4 sessions without a name cannot say/);
    const [first, second, third, nameless] = sessions(
      'moss: stale',
      'moss: stale',
      'moss: stale',
      'unknown'
    );
    const { more: last } = laneWords([
      clear,
      first,
      second,
      third,
      { ...nameless, project: null },
    ]);
    expect(last.at(-1)).toMatch(
      /^moss \(3\) and a session without a name cannot/
    );
  });

  it('cannot tell when nobody can be read, and never says that nothing needs you', () => {
    expect(says('stale', 'unknown')).toEqual({
      waiting: 0,
      head: 'Can’t tell',
      more: ['None of 2 sessions can be read.'],
    });
    expect(says('stale').more).toEqual(['The only session cannot be read.']);
  });
});

describe('the top of the lane', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function lane(all: AgentSession[], state: HubState = SIGNED_IN) {
    const opened = await openPage({ state });
    opened.hub.sessions.set(all);
    await opened.settle();
    return opened;
  }
  const two = sessions('awaiting-input', 'awaiting-permission', 'working');

  it('has the count as a heading, above the notices of the hub', async () => {
    const { page, hub, settle } = await lane(two);
    hub.notices.set(['store-replaced']);
    await settle();
    const heading = page.querySelector('.lane h2')!;
    expect(textOf(heading)).toBe('need you');
    expect(heading.getAttribute('aria-label')).toBe('2 need you');
    expect(textOf(page.querySelector('.lane-body'))).toBe(
      '2need you 3 of 3 read clearly project-0Needs an answer · Terminal project-1Needs permission · Terminal Hub: began an empty storeRead'
    );
  });

  it('says that the sessions are made up in a demo, and nowhere else', async () => {
    const { textOf, hub, settle } = await lane(two);
    expect(textOf('.lane-body')).not.toContain('made up');
    hub.isDemo.set(true);
    await settle();
    expect(textOf('.lane-body')).toContain('These sessions are made up.');
  });

  it('says nothing without a session, and while the hub does not answer', async () => {
    const { page, hub, settle, textOf } = await lane(two);
    hub.isDemo.set(true);
    hub.state.set({ is: 'silent' });
    await settle();
    expect(page.querySelectorAll('.lane h2')).toHaveLength(1);
    expect(textOf('.lane h2')).toBe('Can’t tell');
    expect(textOf('.lane-body')).not.toMatch(/need you|read clearly/);
    hub.state.set(SIGNED_IN);
    hub.sessions.set([]);
    await settle();
    expect(textOf('.lane h2')).toBe('No sessions');
  });
});
