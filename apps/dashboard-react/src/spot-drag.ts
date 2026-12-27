import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  type Direction,
  HOLD_MS,
  HOLD_TOLERANCE_PX,
  MOUSE_DISTANCE_PX,
  type Spots,
  say,
  step,
} from '@m-control/contracts';

export interface Drag {
  readonly id: string;
  readonly from: number;
  readonly to: number | null;
  readonly by: 'pointer' | 'keyboard';
}
interface Press {
  pointer: number;
  id: string;
  tile: HTMLElement;
  x: number;
  y: number;
  hold?: ReturnType<typeof setTimeout>;
  lifted: boolean;
}
interface Props {
  spots: Spots;
  columns: number;
  title: (id: string) => string;
  drop: (from: number, to: number) => void;
}
const ARROWS: Record<string, Direction> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
};
const CLICK_MS = 300;
const DROP_MS = 250;

class SpotDrag {
  private current: Drag | null = null;
  private press: Press | null = null;
  private endedAt = -Infinity;
  private escaped: number | null = null;
  private live = document.createElement('div');
  private readonly off = new AbortController();
  constructor(
    private host: HTMLElement,
    private props: { current: Props },
    private set: (d: Drag | null) => void
  ) {
    this.live.setAttribute('aria-live', 'assertive');
    this.live.className = 'cdk-visually-hidden';
    this.live.style.cssText =
      'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
    document.body.append(this.live);
    const o = { signal: this.off.signal };
    const cap = { ...o, capture: true };
    host.addEventListener('pointerdown', (e) => this.down(e), o);
    host.addEventListener('keydown', (e) => this.key(e), cap);
    host.addEventListener('focusout', () => this.blurred(), o);
    host.addEventListener('click', (e) => this.click(e), cap);
    host.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    host.addEventListener(
      'touchmove',
      (e) => {
        if (this.press?.lifted) e.preventDefault();
      },
      { ...o, passive: false }
    );
    addEventListener('pointermove', (e) => this.move(e), o);
    addEventListener('pointerup', (e) => this.up(e), o);
    addEventListener(
      'pointercancel',
      (e) => {
        if (this.isPress(e)) this.cancel();
      },
      o
    );
  }
  destroy(): void {
    clearTimeout(this.press?.hold);
    this.off.abort();
    this.live.remove();
  }
  check(): void {
    const d = this.current;
    if (d && this.props.current.spots[d.from] !== d.id) this.finish();
  }
  private put(d: Drag | null): void {
    this.current = d;
    this.set(d);
  }
  private say(text: string): void {
    this.live.textContent = text;
  }
  private isPress(e: PointerEvent): boolean {
    return e.pointerId === this.press?.pointer;
  }
  private down(e: PointerEvent): void {
    const tile = (e.target as Element).closest<HTMLElement>('[data-id]');
    if (!tile || this.press || this.current || e.button !== 0) return;
    this.endedAt = -Infinity;
    this.escaped = null;
    this.press = {
      pointer: e.pointerId,
      id: tile.dataset['id']!,
      tile,
      x: e.clientX,
      y: e.clientY,
      lifted: false,
    };
    if (e.pointerType !== 'mouse')
      this.press.hold = setTimeout(() => this.liftPressed(), HOLD_MS);
  }
  private liftPressed(): void {
    const p = this.press!;
    if (!p.tile.isConnected) return this.release();
    p.lifted = true;
    p.tile.setPointerCapture(p.pointer);
    this.lift(p.id, 'pointer');
  }
  private move(e: PointerEvent): void {
    const p = this.press;
    if (!p || !this.isPress(e)) return;
    const [dx, dy] = [e.clientX - p.x, e.clientY - p.y];
    if (!p.lifted) {
      const far = Math.hypot(dx, dy);
      if (p.hold !== undefined) {
        if (far > HOLD_TOLERANCE_PX) this.release();
        return;
      }
      if (far < MOUSE_DISTANCE_PX) return;
      this.liftPressed();
    }
    p.tile.style.translate = `${dx}px ${dy}px`;
    this.over(this.spotAt(e.clientX, e.clientY));
  }
  private up(e: PointerEvent): void {
    if (e.pointerId === this.escaped) this.endedAt = performance.now();
    if (!this.isPress(e)) return;
    if (this.press!.lifted) this.end();
    else this.release();
  }
  private spotAt(x: number, y: number): number | null {
    const box = this.host.getBoundingClientRect();
    const { columns, spots } = this.props.current;
    const rows = spots.length / columns;
    const column = Math.floor(((x - box.left) / box.width) * columns);
    const row = Math.floor(((y - box.top) / box.height) * rows);
    return column >= 0 && column < columns && row >= 0 && row < rows
      ? row * columns + column
      : null;
  }
  private click(e: MouseEvent): void {
    if (this.current || e.timeStamp - this.endedAt < CLICK_MS) {
      e.stopPropagation();
      e.preventDefault();
    }
  }
  private key(e: KeyboardEvent): void {
    const d = this.current;
    if (!d) {
      const id = (e.target as HTMLElement).dataset['id'];
      if (e.key !== ' ' || !id || this.press) return;
      this.lift(id, 'keyboard');
    } else if (e.key === 'Escape') {
      this.escaped = this.press?.pointer ?? null;
      this.cancel();
    } else if (d.by === 'keyboard' && (e.key === ' ' || e.key === 'Enter'))
      this.end();
    else if (d.by === 'keyboard' && ARROWS[e.key]) {
      const { spots, columns } = this.props.current;
      this.over(step(d.to ?? d.from, ARROWS[e.key], spots.length, columns));
    }
    e.preventDefault();
    e.stopPropagation();
  }
  private lift(id: string, by: Drag['by']): void {
    const from = this.props.current.spots.indexOf(id);
    this.put({ id, from, to: from, by });
    this.say(say.lifted(this.props.current.title(id), from));
  }
  private over(to: number | null): void {
    const d = this.current;
    if (!d || d.to === to) return;
    this.put({ ...d, to });
    if (to !== null) this.say(say.over(this.props.current.title(d.id), to));
  }
  private end(): void {
    const d = this.current;
    if (!d || d.to === null) return this.cancel();
    const { drop, title } = this.props.current;
    const text = say.dropped(title(d.id), d.to);
    this.finish(() => drop(d.from, d.to!));
    this.say(text);
  }
  private blurred(): void {
    if (this.current?.by === 'keyboard') this.cancel(false);
  }
  private cancel(refocus = true): void {
    const d = this.current;
    this.finish(undefined, refocus);
    if (d) this.say(say.cancelled(this.props.current.title(d.id), d.from));
  }
  private finish(then?: () => void, refocus = true): void {
    const d = this.current;
    const from = this.press?.tile.getBoundingClientRect();
    this.release();
    if (!d) return;
    this.endedAt = performance.now();
    flushSync(() => {
      this.put(null);
      then?.();
    });
    const tile = this.host.querySelector<HTMLElement>(`[data-id="${d.id}"]`);
    if (d.by === 'keyboard') {
      if (refocus) tile?.focus();
    } else if (tile && from) this.glide(tile, from);
  }
  private glide(tile: HTMLElement, from: DOMRect): void {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const to = tile.getBoundingClientRect();
    const x = from.x + from.width / 2 - to.x - to.width / 2;
    const y = from.y + from.height / 2 - to.y - to.height / 2;
    tile.animate(
      { translate: [`${x}px ${y}px`, '0 0'], zIndex: [9, 9] },
      { duration: DROP_MS, easing: 'ease' }
    );
  }
  private release(): void {
    clearTimeout(this.press?.hold);
    this.press?.tile.style.removeProperty('translate');
    this.press = null;
  }
}

export function useSpotDrag(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const engine = useRef<SpotDrag>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  useLayoutEffect(() => {
    latest.current = props;
  });
  useEffect(() => {
    const e = new SpotDrag(host.current!, latest, setDrag);
    engine.current = e;
    return () => e.destroy();
  }, []);
  // Not in the effect itself: finish() uses flushSync.
  useEffect(() => {
    queueMicrotask(() => engine.current?.check());
  }, [props.spots]);
  return { host, drag };
}
