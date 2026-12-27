import { useCallback, useMemo, useState, useSyncExternalStore } from 'react';
import {
  Columns,
  type DemoHub,
  type DemoOptions,
  type DropMode,
  type Session,
  type Spots,
  place,
  settle,
} from '@m-control/contracts';
import { Board } from './board';
import { Lane } from './lane';
import { WidgetHost } from './widget-host';

const MODES: { mode: DropMode; label: string }[] = [
  { mode: 'swap', label: 'Zamiana miejsc' },
  { mode: 'insert', label: 'Rozsuwanie' },
];

export function App({ hub, options }: { hub: DemoHub; options: DemoOptions }) {
  const sessions = useSyncExternalStore(hub.subscribe, hub.list);
  const [shape] = useState(() => new Columns(options));
  const columns = useSyncExternalStore(shape.subscribe, shape.now);
  const [arranged, setArranged] = useState<Spots>(() =>
    sessions.map((s) => s.id)
  );
  const [mode, setMode] = useState(options.mode);
  const [opened, setOpened] = useState('');
  const spots = settle(
    arranged,
    sessions.map((s) => s.id)
  );
  // A new session takes a spot, and keeps it.
  if (spots !== arranged) setArranged(spots);
  const byId = useMemo(
    () => new Map(sessions.map((s) => [s.id, s])),
    [sessions]
  );
  const open = useCallback((s: Session) => setOpened(s.title), []);
  const { phone, alone, theme, still } = options;

  if (options.widget) return <WidgetHost {...options.widget} />;

  return (
    <div
      className={phone ? 'phone' : undefined}
      data-motion={still ? 'off' : 'on'}
    >
      <div className="stage" data-m={theme}>
        {phone && (
          <div className="bar">
            {MODES.map((m) => (
              <button
                key={m.mode}
                aria-pressed={mode === m.mode}
                onClick={() => setMode(m.mode)}
              >
                {m.label}
              </button>
            ))}
            <button
              className="again"
              onClick={() => {
                setArranged(sessions.map((s) => s.id));
                setOpened('');
              }}
            >
              Od nowa
            </button>
          </div>
        )}
        <div className="ui strip">
          {!alone && <Lane sessions={sessions} onOpen={open} />}
          <Board
            spots={spots}
            sessions={byId}
            columns={columns}
            mode={mode}
            onDrop={(from, to) => setArranged(place(spots, from, to, mode))}
            onOpen={open}
          />
          <div className="opened">{opened}</div>
        </div>
        {phone && (
          <div className="say">
            {opened
              ? `Otwarto: ${opened}`
              : 'Przytrzymaj kafelek, żeby go przenieść. Dotknij, żeby otworzyć.'}
          </div>
        )}
      </div>
    </div>
  );
}
