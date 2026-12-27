import {
  type Draggable,
  KeyboardSensor,
  type KeyboardSensorOptions,
} from '@dnd-kit/dom';
import { type Direction, step } from '@m-control/contracts';

export interface SpotKeyboardOptions extends KeyboardSensorOptions {
  columns: number;
  size: number;
}

/**
 * The sensor of the library moves by a number of pixels, also past the edge of the
 * board. This one moves from spot to spot. A draggable has its spot in `data.spot`,
 * and the id of a droppable is its spot.
 */
export class SpotKeyboardSensor extends KeyboardSensor {
  declare options?: SpotKeyboardOptions;
  private spot = 0;

  protected override handleStart(
    event: KeyboardEvent,
    source: Draggable,
    options: SpotKeyboardOptions | undefined
  ): void {
    this.spot = Number(source.data.spot);
    super.handleStart(event, source, options);
  }

  protected override handleMove(
    direction: Direction,
    event: KeyboardEvent
  ): void {
    if (!this.options) return;
    event.preventDefault();
    const { size, columns } = this.options;
    this.spot = step(this.spot, direction, size, columns);
    const box = this.manager.registry.droppables
      .get(this.spot)
      ?.element?.getBoundingClientRect();
    if (!box) return;
    this.manager.actions.move({
      event,
      to: { x: box.x + box.width / 2, y: box.y + box.height / 2 },
    });
  }
}
