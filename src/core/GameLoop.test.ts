import { describe, expect, it } from 'vitest';
import { FixedStepper, GameLoop, TICK_MS, type LoopClock } from './GameLoop';

describe('FixedStepper', () => {
  it('runs the same number of ticks per second at 60, 144 and 30 Hz', () => {
    for (const hz of [60, 144, 30]) {
      const s = new FixedStepper();
      let ticks = 0;
      for (let i = 0; i < hz * 2; i++) s.advance(1000 / hz, () => ticks++);
      expect(Math.abs(ticks - 120)).toBeLessThanOrEqual(1);
    }
  });

  it('returns alpha in [0, 1) and caps huge frames', () => {
    const s = new FixedStepper();
    let ticks = 0;
    const alpha = s.advance(TICK_MS * 1.5, () => ticks++);
    expect(ticks).toBe(1);
    expect(alpha).toBeCloseTo(0.5);
    ticks = 0;
    s.advance(10_000, () => ticks++);
    expect(ticks).toBeLessThanOrEqual(16);
  });
});

describe('GameLoop', () => {
  it('drives update/render from the frame clock and stops', () => {
    let pending: ((t: number) => void) | null = null;
    const clock: LoopClock = {
      now: () => 0,
      requestFrame: (cb) => ((pending = cb), 1),
      cancelFrame: () => (pending = null),
    };
    let updates = 0;
    let renders = 0;
    const loop = new GameLoop({ update: () => updates++, render: () => renders++ }, clock);
    loop.start();
    for (let i = 1; i <= 60; i++) pending!(i * TICK_MS + 0.01);
    expect(updates).toBe(60);
    expect(renders).toBe(60);
    loop.stop();
    expect(loop.running).toBe(false);
  });
});
