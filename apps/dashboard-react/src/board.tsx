import { type CSSProperties, memo, useEffect, useMemo, useState } from 'react';
import { pointerIntersection } from '@dnd-kit/collision';
import {
  Accessibility,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  PointerActivationConstraints,
  PointerSensor,
} from '@dnd-kit/dom';
import {
  DragDropProvider,
  useDragDropManager,
  useDraggable,
  useDroppable,
} from '@dnd-kit/react';
import {
  type DropMode,
  HOLD_MS,
  HOLD_TOLERANCE_PX,
  MOUSE_DISTANCE_PX,
  type Session,
  type Spots,
  cellArea,
  say,
  shownAt,
  tileClass,
} from '@m-control/contracts';
import { SessionTile } from './session-tile';
import { SpotKeyboardSensor } from './spot-keyboard-sensor';

// Outside of the components: the library reads these once, so a value from a render
// would go stale. What they need of a tile is in its `data`.
const pointer = PointerSensor.configure({
  activationConstraints: (event) =>
    event.pointerType === 'mouse'
      ? [
          new PointerActivationConstraints.Distance({
            value: MOUSE_DISTANCE_PX,
          }),
        ]
      : [
          new PointerActivationConstraints.Delay({
            value: HOLD_MS,
            tolerance: HOLD_TOLERANCE_PX,
          }),
        ],
});

const KEYS = {
  start: ['Space'],
  cancel: ['Escape'],
  end: ['Space', 'Enter'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
};

const announcements = Accessibility.configure({
  announcements: {
    dragstart: ({ operation: { source } }: DragStartEvent) =>
      source ? say.lifted(source.data.title, source.data.spot) : undefined,
    // Also called right after the lift, for the spot that the tile is from.
    dragover: ({ operation: { source, target } }: DragOverEvent) => {
      if (!source || !target) return undefined;
      return source.data.spot === target.id
        ? say.lifted(source.data.title, source.data.spot)
        : say.over(source.data.title, Number(target.id));
    },
    dragend: ({ operation: { source, target }, canceled }: DragEndEvent) => {
      if (!source) return undefined;
      return canceled || !target
        ? say.cancelled(source.data.title, source.data.spot)
        : say.dropped(source.data.title, Number(target.id));
    },
  },
});
const withAnnouncements = <T,>(defaults: T[]) => [...defaults, announcements];

interface Drag {
  id: string;
  from: number;
  to: number | null;
}

// memo: every update of a session renders the board, and only one tile changes.
const Tile = memo(function Tile({
  s,
  spot,
  at,
  columns,
  join,
  dragging,
  onOpen,
}: {
  s: Session;
  spot: number;
  /** Where it is drawn while another tile hovers. */
  at: number;
  columns: number;
  join: boolean;
  dragging: boolean;
  onOpen: (s: Session) => void;
}) {
  const { ref, isDragSource } = useDraggable({
    id: s.id,
    data: { spot, title: s.title },
  });
  const style = {
    '--dx': (at % columns) - (spot % columns),
    '--dy': Math.floor(at / columns) - Math.floor(spot / columns),
  } as CSSProperties;
  return (
    <article
      ref={ref}
      data-open=""
      data-id={s.id}
      tabIndex={0}
      role="button"
      className={`${tileClass(s, join)}${isDragSource ? ' lifted' : ''}`}
      style={style}
      onClick={() => onOpen(s)}
      onKeyDown={(e) => e.key === 'Enter' && !dragging && onOpen(s)}
      onContextMenu={(e) => e.preventDefault()}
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
  look: '' | 'from' | 'to';
}) {
  const { ref } = useDroppable({
    id: spot,
    collisionDetector: pointerIntersection,
  });
  return (
    <div
      ref={ref}
      className={`cell ${look}`}
      data-spot={spot}
      style={{ gridArea: cellArea(spot, columns) }}
    />
  );
});

/** The library goes on dragging when the dragged element is gone. */
function EndDrag({ when }: { when: boolean }) {
  const manager = useDragDropManager();
  useEffect(() => {
    if (when) void manager?.actions.stop({ canceled: true });
  }, [when, manager]);
  // Nor does it stop when the focus leaves a tile that the keyboard has lifted.
  useEffect(() => {
    const stop = () => {
      if (manager?.dragOperation.activatorEvent instanceof KeyboardEvent)
        void manager.actions.stop({ canceled: true });
    };
    addEventListener('focusout', stop);
    return () => removeEventListener('focusout', stop);
  }, [manager]);
  return null;
}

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
  const [drag, setDrag] = useState<Drag | null>(null);
  const at = (i: number) => sessions.get(spots[i] ?? '');
  const size = spots.length;
  const sensors = useMemo(
    () => [
      pointer,
      {
        plugin: SpotKeyboardSensor,
        options: { columns, size, keyboardCodes: KEYS },
      },
    ],
    [columns, size]
  );

  return (
    <DragDropProvider
      sensors={sensors}
      plugins={withAnnouncements}
      onDragStart={({ operation: { source } }) => {
        const from = spots.indexOf(String(source?.id));
        setDrag({ id: String(source?.id), from, to: from });
      }}
      onDragOver={({ operation: { target } }) =>
        setDrag((d) => d && { ...d, to: target ? Number(target.id) : null })
      }
      onDragEnd={({ operation: { target }, canceled }) => {
        if (drag && target && !canceled) onDrop(drag.from, Number(target.id));
        setDrag(null);
      }}
    >
      <EndDrag when={drag !== null && spots[drag.from] !== drag.id} />
      <div className={`board g${size}${drag ? ' is-dragging' : ''}`}>
        {spots.map((id, i) => {
          const s = at(i);
          return s ? (
            <Tile
              key={s.id}
              s={s}
              spot={i}
              columns={columns}
              join={
                i % columns > 0 && size !== 12 && at(i - 1)?.repo === s.repo
              }
              at={drag?.to == null ? i : shownAt(i, drag.from, drag.to, mode)}
              dragging={drag !== null}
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
    </DragDropProvider>
  );
}
