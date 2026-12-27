import {
  MARK,
  type Session,
  age,
  byWait,
  count,
  readClearly,
  word,
} from '@m-control/contracts';
import { Icon, Middle, WaitBar } from './session-tile';

export function Lane({
  sessions,
  onOpen,
}: {
  sessions: readonly Session[];
  onOpen: (s: Session) => void;
}) {
  const waiting = byWait(sessions);
  return (
    <aside className="lane">
      {waiting.length > 0 ? (
        <div className="lanehead">
          <span className="count num">{waiting.length}</span>
          <b>
            {waiting.length === 1 ? 'needs' : 'need'} you
            <small>{readClearly(sessions)}</small>
          </b>
        </div>
      ) : (
        <div className="calm">Nothing needs you</div>
      )}
      {waiting.slice(0, 3).map((s) => (
        <div
          key={s.id}
          className="litem"
          data-open=""
          tabIndex={0}
          role="button"
          onClick={() => onOpen(s)}
          onKeyDown={(e) => e.key === 'Enter' && onOpen(s)}
        >
          <div className="r">
            <span className="age num">{age(s.minutes)}</span>
            <div className="min0">
              <div className="n clip">
                <Middle text={s.repo} />
              </div>
              <div className="w clip">
                {word(s)} · {s.at}
              </div>
            </div>
          </div>
          <WaitBar minutes={s.minutes} />
        </div>
      ))}
      {waiting.length < 3 &&
        (['failed', 'done'] as const)
          .filter((k) => count(sessions, k) > 0)
          .map((k) => (
            <div key={k} className="also">
              <Icon name={k} />
              <span>
                {count(sessions, k)} {k === 'done' ? 'done, not read' : k}
              </span>
            </div>
          ))}
      <div className="lanefoot">
        <svg
          className="logo"
          viewBox="-8 -8 384 252"
          role="img"
          aria-label="m-control"
          dangerouslySetInnerHTML={{ __html: MARK }}
        />
        <span className="ver">v0.3.0</span>
        <span className="clock num">14:32</span>
        <button className="btn line icbtn" aria-label="Settings">
          <Icon name="settings" />
        </button>
      </div>
    </aside>
  );
}
