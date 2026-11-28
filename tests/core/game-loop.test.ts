import { describe, expect, it } from 'vitest';
import { GameLoop } from '../../src/core/GameLoop';

describe('GameLoop', () => {
  it('выполняет ровно 2 тика за 2 шага', () => {
    const ticks: number[] = [];
    let renders = 0;
    const loop = new GameLoop({
      tick: (dt) => ticks.push(dt),
      render: () => renders++,
    });
    loop.advance(2 / 60);
    expect(ticks).toHaveLength(2);
    expect(ticks.every((dt) => Math.abs(dt - 1 / 60) < 1e-9)).toBe(true);
    expect(renders).toBe(1);
  });

  it('не зависит от длины кадров: 1 сек = 60 тиков', () => {
    let count = 0;
    const loop = new GameLoop({ tick: () => count++, render: () => {} });
    for (let i = 0; i < 60; i++) loop.advance(1 / 60);
    expect(count).toBe(60);
  });

  it('не накапливает тики в одном кадре при спирали смерти', () => {
    let count = 0;
    const loop = new GameLoop({ tick: () => count++, render: () => {}, maxStepsPerFrame: 5 });
    loop.advance(10); // 600 шагов — должно быть ограничено 5
    expect(count).toBe(5);
  });
});
