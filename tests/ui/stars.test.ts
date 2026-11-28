import { describe, expect, it } from 'vitest';
import { starCount } from '../../src/ui/HUD';

describe('starCount (T4-03)', () => {
  it('0..3 в норме', () => {
    expect(starCount(0)).toBe(0);
    expect(starCount(1)).toBe(1);
    expect(starCount(3)).toBe(3);
  });

  it('кламп сверху и снизу', () => {
    expect(starCount(5)).toBe(3);
    expect(starCount(-2)).toBe(0);
  });
});
