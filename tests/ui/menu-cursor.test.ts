import { describe, expect, it } from 'vitest';
import { menuCursor } from '../../src/ui/Menus';

describe('menuCursor (T4-05)', () => {
  it('цикл: вверх с 0 → последний пункт', () => {
    expect(menuCursor(-1, 0, 4)).toBe(3);
  });

  it('цикл: вниз с последнего → 0', () => {
    expect(menuCursor(1, 3, 4)).toBe(0);
  });

  it('кламп: обычный шаг вниз и вверх', () => {
    expect(menuCursor(1, 1, 4)).toBe(2);
    expect(menuCursor(-1, 2, 4)).toBe(1);
  });

  it('пустой список → 0', () => {
    expect(menuCursor(1, 0, 0)).toBe(0);
    expect(menuCursor(-1, 5, 0)).toBe(0);
  });
});
