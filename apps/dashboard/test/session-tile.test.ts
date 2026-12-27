import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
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
  let tile: HTMLElement;
  let show: (s: Session) => Promise<void>;

  beforeEach(() => {
    const fixture = TestBed.createComponent(SessionTile);
    tile = fixture.nativeElement;
    show = (s) => {
      fixture.componentRef.setInput('mcSessionTile', s);
      return fixture.whenStable();
    };
  });

  it('says what a waiting session needs, and for how long', async () => {
    await show(session);
    expect(tile.textContent).toContain('Needs permission');
    expect(tile.textContent).toContain('15 min');
    expect(tile.querySelector<HTMLElement>('.wait i')?.style.width).toBe('50%');
  });

  it('has a wait bar only while the session waits', async () => {
    await show(session);
    await show({ ...session, status: 'working', likely: true });
    expect(tile.textContent).toContain('Probably working');
    expect(tile.querySelector('.wait')).toBeNull();
  });
});
