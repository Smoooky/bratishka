/**
 * Fixed-timestep game loop (04-tech-spec §5.1, §6.8).
 *
 * Logic always advances in whole ticks of TICK_MS (60 TPS), so a 144 Hz monitor
 * runs the game at the same speed as a 60 Hz one. Rendering happens once per
 * animation frame with `alpha` = how far we are into the next tick (0..1).
 * All gameplay numbers in the docs are "per frame" = per tick.
 */

export const TICKS_PER_SECOND = 60;
export const TICK_MS = 1000 / TICKS_PER_SECOND;
/** 1 game minute = 30 real seconds (02-game-design §5.6). */
export const TICKS_PER_GAME_MINUTE = 30 * TICKS_PER_SECOND;

/** Longest frame we will try to catch up on; anything longer (tab switch, breakpoint) is dropped. */
const MAX_FRAME_MS = 250;

/**
 * Pure accumulator, separated from requestAnimationFrame so it can be tested.
 */
export class FixedStepper {
  private accumulator = 0;

  /** Feeds `elapsedMs` of real time, runs as many ticks as fit, returns render alpha. */
  advance(elapsedMs: number, tick: () => void): number {
    this.accumulator += Math.min(Math.max(elapsedMs, 0), MAX_FRAME_MS);
    while (this.accumulator >= TICK_MS) {
      tick();
      this.accumulator -= TICK_MS;
    }
    return this.accumulator / TICK_MS;
  }

  reset(): void {
    this.accumulator = 0;
  }
}

export interface LoopHooks {
  update(): void;
  render(alpha: number): void;
}

export interface LoopClock {
  now(): number;
  requestFrame(cb: (time: number) => void): number;
  cancelFrame(handle: number): void;
}

const browserClock = (): LoopClock => ({
  now: () => performance.now(),
  requestFrame: (cb) => requestAnimationFrame(cb),
  cancelFrame: (h) => cancelAnimationFrame(h),
});

export class GameLoop {
  private readonly stepper = new FixedStepper();
  private handle: number | null = null;
  private last = 0;
  private readonly clock: LoopClock;

  constructor(
    private readonly hooks: LoopHooks,
    clock?: LoopClock,
  ) {
    this.clock = clock ?? browserClock();
  }

  get running(): boolean {
    return this.handle !== null;
  }

  start(): void {
    if (this.handle !== null) return;
    this.stepper.reset();
    this.last = this.clock.now();
    this.handle = this.clock.requestFrame(this.frame);
  }

  stop(): void {
    if (this.handle === null) return;
    this.clock.cancelFrame(this.handle);
    this.handle = null;
  }

  private readonly frame = (time: number): void => {
    const elapsed = time - this.last;
    this.last = time;
    const alpha = this.stepper.advance(elapsed, () => this.hooks.update());
    this.hooks.render(alpha);
    if (this.handle !== null) this.handle = this.clock.requestFrame(this.frame);
  };
}
