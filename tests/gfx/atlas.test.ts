import { describe, expect, it } from 'vitest';
import { computeAnimFrame, drawSprite, hasSheet, loadSheet, type AnimDef } from '../../src/gfx/atlas';
import { ACTIVE_SHEET_IDS, CHARACTER_SHEETS, preloadCharacterSheets } from '../../src/gfx/sprites/sheets';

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

describe('atlas: Hi-Bit геометрия листа', () => {
  it('кадр 64×96, ступни в (32, 88), атлас 256×1632', () => {
    for (const spec of CHARACTER_SHEETS) {
      expect(spec.frameW).toBe(64);
      expect(spec.frameH).toBe(96);
      expect(spec.anchorX).toBe(32);
      expect(spec.anchorY).toBe(88);
    }
  });

  it('17 строк поз 0..16, кадры не выходят за 4 колонки', () => {
    for (const spec of CHARACTER_SHEETS) {
      const rows = Object.values(spec.anims).map((a) => a.row);
      expect(rows).toHaveLength(17);
      expect(Math.max(...rows)).toBe(16);
      for (const anim of Object.values(spec.anims)) {
        expect(anim.frames).toBeGreaterThan(0);
        expect(anim.frames).toBeLessThanOrEqual(4);
      }
    }
  });
});

describe('atlas: мягкий fallback на Rig', () => {
  it('незагруженный лист → drawSprite мгновенно возвращает false', () => {
    const ctx = null as unknown as CanvasRenderingContext2D;
    expect(hasSheet('courier')).toBe(false);
    expect(drawSprite(ctx, { sheetId: 'courier', anim: 'walk', x: 0, y: 0, scale: 0.5 })).toBe(false);
    expect(drawSprite(ctx, { sheetId: 'missing', anim: 'idle', x: 0, y: 0 })).toBe(false);
  });

  it('предзагрузка не регистрирует листы в node-окружении (нет DOM)', () => {
    expect(ACTIVE_SHEET_IDS.has('courier')).toBe(true);
    for (const id of ACTIVE_SHEET_IDS) expect(CHARACTER_SHEETS.some((s) => s.id === id)).toBe(true);
    preloadCharacterSheets();
    for (const spec of CHARACTER_SHEETS) expect(hasSheet(spec.id)).toBe(false);
  });

  it('в node-окружении loadSheet не падает и не регистрирует лист', async () => {
    const ok = await loadSheet({ id: 'test_sheet', frameW: 64, frameH: 96, anchorX: 32, anchorY: 88, anims: {} });
    expect(ok).toBe(false);
    expect(hasSheet('test_sheet')).toBe(false);
  });
});
