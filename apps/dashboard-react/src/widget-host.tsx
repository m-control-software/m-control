import { type ComponentType, Suspense, lazy } from 'react';

type Settings = Record<string, unknown>;
type Module = { default: ComponentType<never> };

/** What B-403 needs: a widget that only the data names, loaded when it is shown. */
const WIDGETS: Record<string, ComponentType<Settings>> = Object.fromEntries(
  Object.entries({
    note: () => import('./widgets/note'),
    tally: () => import('./widgets/tally'),
  } satisfies Record<string, () => Promise<Module>>).map(([kind, load]) => [
    kind,
    lazy(load as () => Promise<{ default: ComponentType<Settings> }>),
  ])
);

export function WidgetHost({
  kind,
  settings,
}: {
  kind: string;
  settings: Settings;
}) {
  const Widget = WIDGETS[kind];
  if (!Widget) return <p>No widget "{kind}".</p>;
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Widget {...settings} />
    </Suspense>
  );
}
