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
});
