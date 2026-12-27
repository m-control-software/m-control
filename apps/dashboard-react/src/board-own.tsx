// React with an own drag, for a fair comparison: written for the verification of B-103.
import { type CSSProperties, memo } from 'react';
import {
  type DropMode,
  type Session,
  type Spots,
  cellArea,
  shownAt,
  tileClass,
} from '@m-control/contracts';
import { SessionTile } from './session-tile';
import { useSpotDrag } from './spot-drag';

const Tile = memo(function Tile({
  s,
  spot,
  at,
  columns,
  join,
  lifted,
  onOpen,
}: {
  s: Session;
  spot: number;
  at: number;
  columns: number;
  join: boolean;
  lifted: boolean;
  onOpen: (s: Session) => void;
}) {
  const style = {
    '--dx': (at % columns) - (spot % columns),
    '--dy': Math.floor(at / columns) - Math.floor(spot / columns),
  } as CSSProperties;
  return (
    <article
      data-open=""
      data-id={s.id}
      tabIndex={0}
      role="button"
      className={`${tileClass(s, join)}${lifted ? ' lifted' : ''}`}
      style={style}
      onClick={() => onOpen(s)}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(s)}
    >
      <SessionTile s={s} />
    </article>
  );
});
const Cell = memo(function Cell({
  spot,
  columns,
  look,
}: {
  spot: number;
  columns: number;
  look: string;
}) {
  return (
    <div
      className={`cell ${look}`}
      data-spot={spot}
      style={{ gridArea: cellArea(spot, columns) }}
    />
  );
});
export function Board({
  spots,
  sessions,
  columns,
  mode,
  onDrop,
  onOpen,
}: {
  spots: Spots;
  sessions: ReadonlyMap<string, Session>;
  columns: number;
  mode: DropMode;
  onDrop: (from: number, to: number) => void;
  onOpen: (s: Session) => void;
}) {
  const { host, drag } = useSpotDrag({
    spots,
    columns,
    title: (id) => sessions.get(id)?.title ?? '',
    drop: onDrop,
  });
  const at = (i: number) => sessions.get(spots[i] ?? '');
  const size = spots.length;
  const drawn = (i: number) =>
    !drag || drag.to === null
      ? i
      : i === drag.from
        ? drag.by === 'keyboard'
          ? drag.to
          : i
        : shownAt(i, drag.from, drag.to, mode);
  return (
    <div ref={host} className={`board g${size}${drag ? ' is-dragging' : ''}`}>
      {spots.map((id, i) => {
        const s = at(i);
        return s ? (
          <Tile
            key={s.id}
            s={s}
            spot={i}
            columns={columns}
            at={drawn(i)}
            lifted={drag?.id === s.id}
            join={i % columns > 0 && size !== 12 && at(i - 1)?.repo === s.repo}
            onOpen={onOpen}
          />
        ) : (
          <div key={`empty-${i}-${id}`} className="spot" />
        );
      })}
      {spots.map((_, i) => (
        <Cell
          key={i}
          spot={i}
          columns={columns}
          look={drag?.to === i ? 'to' : drag?.from === i ? 'from' : ''}
        />
      ))}
    </div>
  );
}
