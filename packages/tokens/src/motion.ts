/**
 * Everything that moves. Reduced motion needs no help from a component: the CSS
 * ends every animation and transition at once, wherever it comes from.
 *
 * The design has no elevation: no shadow, and nothing floats above anything else.
 * So there is no token for it.
 */

export type MotionId = 'spin' | 'arrive' | 'breathe' | 'caret';

export interface Motion {
  duration: string;
  easing: string;
  repeat: number | 'infinite';
  /** The keyframes: a place in time and what the element looks like there. */
  frames: Record<string, Record<string, string>>;
}

export const MOTION: Record<MotionId, Motion> = {
  /** The icon of a session that works or starts. */
  spin: {
    duration: '6s',
    easing: 'linear',
    repeat: 'infinite',
    frames: { to: { transform: 'rotate(360deg)' } },
  },
  /** A tile that starts to wait: three pulses, and then it stays lit. */
  arrive: {
    duration: '0.9s',
    easing: 'ease-in-out',
    repeat: 3,
    frames: { '50%': { filter: 'brightness(1.35)' } },
  },
  /** The edge of the strip during an alert. */
  breathe: {
    duration: '3.2s',
    easing: 'ease-in-out',
    repeat: 'infinite',
    frames: { '50%': { opacity: '0.3' } },
  },
  caret: {
    duration: '1.2s',
    easing: 'steps(1)',
    repeat: 'infinite',
    frames: { '50%': { opacity: '0.3' } },
  },
};

/** How strongly the colour of the text covers a control in each state. */
export const STATE = { hover: 0.1, press: 0.22, disabled: 0.35 } as const;
/** A pressed control gets this much smaller. */
export const PRESS_SCALE = 0.975;
