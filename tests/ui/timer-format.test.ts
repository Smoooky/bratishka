import { describe, expect, it } from 'vitest';
import { minutesToClock } from '../../src/ui/HUD';

describe('minutesToClock (T4-02)', () => {
  it('1385 → 23:05', () => {
    expect(minutesToClock(1385)).toBe('23:05');
  });

  it('1345 → 22:25 (Акт 0)', () => {
    expect(minutesToClock(1345)).toBe('22:25');
  });

  it('1440 → 00:00 (обнуление таймера)', () => {
    expect(minutesToClock(1440)).toBe('00:00');
  });

  it('0 → 00:00', () => {
    expect(minutesToClock(0)).toBe('00:00');
  });

  it('паддинг минут', () => {
    expect(minutesToClock(605)).toBe('10:05');
  });
});
