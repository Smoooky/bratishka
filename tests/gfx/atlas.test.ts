import { describe, expect, it } from 'vitest';
import { computeAnimFrame, drawSprite, hasSheet, loadSheet, type AnimDef } from '../../src/gfx/atlas';

const walk: AnimDef = { row: 1, frames: 4, fps: 10, loop: true };
const attack: AnimDef = { row: 13, frames: 3, fps: 10, loop: false };

describe('atlas: выбор кадра', () => {
  it('зацикленная анимация идёт по fps и переходит через край', () => {
    expect(computeAnimFrame(walk, 0)).toBe(0);
    expect(computeAnimFrame(walk, 0.1)).toBe(1);
    expect(computeAnimFrame(walk, 0.35)).toBe(3);
    expect(computeAnimFrame(walk, 0.4)).toBe(0);
    expect(computeAnimFrame(walk, 1.05)).toBe(2);
  });

  it('незацикленная анимация залипает на последнем кадре', () => {
    expect(computeAnimFrame(attack, 0)).toBe(0);
    expect(computeAnimFrame(attack, 0.1)).toBe(1);
    expect(computeAnimFrame(attack, 0.2)).toBe(2);
    expect(computeAnimFrame(attack, 99)).toBe(2);
  });

  it('один кадр и отрицательное/нулевое время безопасны', () => {
    expect(computeAnimFrame({ row: 0, frames: 1, fps: 20 }, 5)).toBe(0);
    expect(computeAnimFrame(walk, -1)).toBe(0);
    expect(computeAnimFrame({ row: 0, frames: 0, fps: 0 }, 1)).toBe(0);
  });
});

describe('atlas: мягкий fallback на Rig', () => {
  it('незагруженный лист → drawSprite мгновенно возвращает false', () => {
    const ctx = null as unknown as CanvasRenderingContext2D;
    expect(hasSheet('courier')).toBe(false);
    expect(drawSprite(ctx, { sheetId: 'courier', anim: 'walk', x: 0, y: 0 })).toBe(false);
    expect(drawSprite(ctx, { sheetId: 'missing', anim: 'idle', x: 0, y: 0 })).toBe(false);
  });

  it('в node-окружении loadSheet не падает и не регистрирует лист', async () => {
    const ok = await loadSheet({ id: 'test_sheet', frameW: 32, frameH: 48, anchorX: 16, anchorY: 44, anims: {} });
    expect(ok).toBe(false);
    expect(hasSheet('test_sheet')).toBe(false);
  });
});
