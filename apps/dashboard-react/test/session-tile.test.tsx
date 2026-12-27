// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Session } from '@m-control/contracts';
import { SessionTile } from '../src/session-tile';

const session: Session = {
  id: 'a',
  repo: 'tidepool',
  branch: 'main',
  title: 'Fix the flaky sync test',
  agent: 'Claude Code',
  at: 'Terminal',
  status: 'permission',
  minutes: 15,
  sub: 'Answer in the terminal',
  read: '1 s',
};

describe('SessionTile', () => {
  // Testing Library does this by itself only with the globals of Vitest.
  afterEach(cleanup);

  it('says what a waiting session needs, and for how long', () => {
    const { container } = render(<SessionTile s={session} />);
    expect(container.textContent).toContain('Needs permission');
    expect(container.textContent).toContain('15 min');
    const bar = container.querySelector<HTMLElement>('.wait i');
    expect(bar?.style.width).toBe('50%');
  });

  it('has a wait bar only while the session waits', () => {
    const { container, rerender } = render(<SessionTile s={session} />);
    rerender(
      <SessionTile s={{ ...session, status: 'working', likely: true }} />
    );
    expect(container.textContent).toContain('Probably working');
    expect(container.querySelector('.wait')).toBeNull();
  });
});
