import { memo, useEffect, useLayoutEffect, useRef } from 'react';
import {
  ICONS,
  type Session,
  type Status,
  age,
  fitMiddle,
  isNeed,
  waitPercent,
  word,
} from '@m-control/contracts';

export function Icon({ name }: { name: Status | 'settings' }) {
  return (
    <svg
      className={`i i-${name}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** A name that is cut in the middle when it does not fit. */
export function Middle({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => fitMiddle(ref.current!, text), [text]);
  useEffect(() => {
    const fit = () => ref.current && fitMiddle(ref.current, text);
    addEventListener('resize', fit);
    void document.fonts?.ready.then(fit);
    return () => removeEventListener('resize', fit);
  }, [text]);
  return <span ref={ref} />;
}

export function WaitBar({ minutes }: { minutes: number | null }) {
  return (
    <div className="wait">
      <i style={{ width: `${waitPercent(minutes)}%` }} />
    </div>
  );
}

/** What is inside a tile. The board gives it its place and its behaviour. */
export const SessionTile = memo(function SessionTile({ s }: { s: Session }) {
  return (
    <>
      <div className="meta">
        <span className="clip">
          {s.agent} · {s.at}
        </span>
        <span className="num">read {s.read} ago</span>
      </div>
      <div className="name clip">
        <Middle text={s.repo} />
      </div>
      <div className="title clip">{s.title}</div>
      <div className="branch clip">
        <Middle text={s.branch} />
      </div>
      <div className="st">
        <Icon name={s.status} />
        <span className="clip">{word(s)}</span>
      </div>
      <div className="subrow">
        <span className="sub clip">{s.sub}</span>
        <span className="age num">{age(s.minutes)}</span>
      </div>
      {isNeed(s) && <WaitBar minutes={s.minutes} />}
    </>
  );
});
