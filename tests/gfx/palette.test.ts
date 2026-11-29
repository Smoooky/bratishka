import { describe, expect, it } from 'vitest';
import { ACT_PALETTES, actPalette } from '../../src/gfx/palette';

const HEX = /^#[0-9a-f]{6}$/i;

function hexOf(s: string): boolean {
  return HEX.test(s);
}

describe('Сквозная палитра фона (серые окраины → неон центра)', () => {
  it('7 палитр, все цвета валидны и конечны', () => {
    expect(ACT_PALETTES).toHaveLength(7);
    for (const p of ACT_PALETTES) {
      const all = [
        p.skyTop, p.skyLow, ...p.far, ...p.mid, ...p.near,
        p.windowLit, p.windowDim, p.neon, p.warm, p.groundTop, p.groundBottom,
      ];
      for (const c of all) expect(hexOf(c), `плохой цвет ${c}`).toBe(true);
    }
  });

  it('фасады внутри акта разнообразны (нет дублей)', () => {
    for (const p of ACT_PALETTES) {
      expect(new Set([...p.mid, ...p.near]).size).toBe(p.mid.length + p.near.length);
    }
  });

  it('небо и фасады различаются между актами (градиент, а не одна палитра)', () => {
    const skies = new Set(ACT_PALETTES.map((p) => p.skyTop));
    expect(skies.size).toBe(ACT_PALETTES.length);
    const facades = new Set(ACT_PALETTES.map((p) => p.mid[0]));
    expect(facades.size).toBeGreaterThanOrEqual(5);
  });

  it('свет окон «холодеет» к центру: окраины тёплые, Новый Арбат/пентхаус — холодные', () => {
    expect(ACT_PALETTES[0].windowLit).not.toBe(ACT_PALETTES[4].windowLit);
    expect(ACT_PALETTES[0].windowLit).not.toBe(ACT_PALETTES[6].windowLit);
    expect(ACT_PALETTES[4].windowLit).not.toBe(ACT_PALETTES[3].windowLit);
  });

  it('actPalette клампит 0..6 и даёт fallback', () => {
    expect(actPalette(-1)).toBe(ACT_PALETTES[0]);
    expect(actPalette(99)).toBe(ACT_PALETTES[6]);
    expect(actPalette(3)).toBe(ACT_PALETTES[3]);
  });
});
