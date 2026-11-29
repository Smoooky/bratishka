import { describe, expect, it } from 'vitest';
import { Civilian } from '../../src/entities/CivilianAI';

describe('Civilian', () => {
  it('гуляет спокойно без боя', () => {
    const c = new Civilian('c1', 0, 150);
    c.updateAI(1 / 60, false);
    expect(c.aiState).toBe('walk');
    expect(c.state.vx).toBeGreaterThan(0);
  });

  it('паникует при бое рядом', () => {
    const c = new Civilian('c1', 0, 150);
    c.updateAI(1 / 60, true);
    expect(c.aiState).toBe('panic');
    expect(c.state.vx).toBeLessThan(0); // бежит от
  });

  it('падение даёт дроп 2000..5000', () => {
    const c = new Civilian('c1', 0, 150);
    const drop = c.knock();
    expect(c.aiState).toBe('down');
    expect(c.alive).toBe(false);
    expect(drop).toBeGreaterThanOrEqual(2000);
    expect(drop).toBeLessThanOrEqual(5000);
  });

  it('агрессивный: догоняет и бьёт с кулдауном', () => {
    const c = new Civilian('c1', 0, 150);
    c.hostile = true;
    // далеко — бежит к игроку
    expect(c.updateHostile(1 / 60, 100, 150)).toBe(false);
    expect(c.state.vx).toBeGreaterThan(0);
    // вплотную — атака готова
    const near = new Civilian('c2', 100, 150);
    near.hostile = true;
    expect(near.updateHostile(1 / 60, 102, 150)).toBe(true);
    expect(near.updateHostile(1 / 60, 102, 150)).toBe(false); // кулдаун
  });

  it('flee убегает от игрока', () => {
    const c = new Civilian('c1', 0, 150);
    c.flee();
    expect(c.aiState).toBe('panic');
    expect(c.state.vx).toBeLessThan(0);
  });

  it('becomeHostile даёт HP 30 — настоящий бой, а не нокаут', () => {
    const c = new Civilian('c1', 0, 150);
    c.becomeHostile();
    expect(c.hostile).toBe(true);
    expect(c.state.hp).toBe(30);
    expect(c.state.maxHp).toBe(30);
  });
});
