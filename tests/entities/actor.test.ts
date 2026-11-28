import { describe, expect, it } from 'vitest';
import { Actor } from '../../src/entities/Actor';

describe('Actor (T2-01)', () => {
  it('takeDamage уменьшает HP и убивает при 0', () => {
    const a = new Actor({ id: 'a', kind: 'enemy', x: 0, y: 0, hp: 30 });
    a.takeDamage(12);
    expect(a.state.hp).toBe(18);
    expect(a.alive).toBe(true);

    a.takeDamage(18);
    expect(a.state.hp).toBe(0);
    expect(a.alive).toBe(false);
  });

  it('HP клампится по [0, maxHp] (отрицательный урон = лечение)', () => {
    const a = new Actor({ id: 'a', kind: 'enemy', x: 0, y: 0, hp: 50, maxHp: 100 });
    a.takeDamage(-10);
    expect(a.state.hp).toBe(60);

    a.takeDamage(1000);
    expect(a.state.hp).toBe(0);
    expect(a.alive).toBe(false);
  });

  it('zIndex = глубина отрисовки (state.y)', () => {
    const a = new Actor({ id: 'a', kind: 'enemy', x: 0, y: 140, hp: 10 });
    expect(a.zIndex).toBe(140);
  });

  it('update интегрирует скорость (px/сек × dt)', () => {
    const a = new Actor({ id: 'a', kind: 'enemy', x: 0, y: 0, hp: 10 });
    a.state.vx = 60;
    a.state.vy = -30;
    a.update(0.5);
    expect(a.state.x).toBe(30);
    expect(a.state.y).toBe(-15);
  });
});
