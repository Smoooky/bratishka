import { describe, expect, it } from 'vitest';
import { typewriter } from '../../src/ui/DialogBox';

describe('typewriter (T4-04)', () => {
  it('рост k со временем', () => {
    expect(typewriter(10, 0, 5)).toBe(0);
    expect(typewriter(10, 1, 5)).toBe(5);
    expect(typewriter(10, 2, 5)).toBe(10);
  });

  it('остановка на длине текста', () => {
    expect(typewriter(3, 100, 5)).toBe(3);
  });

  it('отрицательное время → 0', () => {
    expect(typewriter(10, -1, 5)).toBe(0);
  });
});
