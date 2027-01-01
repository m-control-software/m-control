/** Both clocks and the timers. The hub hands in the real ones. */
export interface Clock {
  /** The clock of the day, in ms since 1970. */
  wall(): number;
  /** A clock that only runs forward, in ms. */
  elapsed(): number;
  /** Calls once, later. Gives a function that takes it back. */
  after(ms: number, act: () => void): () => void;
}
